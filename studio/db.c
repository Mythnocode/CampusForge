#include <stdio.h>
#include <stdlib.h>
#include <stdarg.h>
#include <math.h>
#include <string.h>
#include "sqlite3.h"
#include "api.h"
#include "buildings.h"

// Only the C service owns the database. Each revision is an immutable, complete
// JSON document; the current pointer and redo trail are updated atomically.
static sqlite3 *db;
static sqlite3_stmt *sql(const char *fmt,...){
    va_list args;va_start(args,fmt);
    char *text=sqlite3_vmprintf(fmt,args);va_end(args);
    sqlite3_stmt *st=NULL;
    if(sqlite3_prepare_v2(db,text,-1,&st,NULL)!=SQLITE_OK)fprintf(stderr,"%s\n",sqlite3_errmsg(db));
    sqlite3_free(text);
    return st;
}
static bool run(sqlite3_stmt *st){
    bool ok=st&&sqlite3_step(st)==SQLITE_DONE;
    sqlite3_finalize(st);return ok;
}
static int scalar(sqlite3_stmt *st){
    int n=sqlite3_step(st)==SQLITE_ROW?sqlite3_column_int(st,0):0;
    sqlite3_finalize(st);return n;
}
static J *doc(sqlite3_stmt *st){
    J *s=sqlite3_step(st)==SQLITE_ROW?cJSON_Parse((const char *)sqlite3_column_text(st,0)):NULL;
    sqlite3_finalize(st);return s;
}
static J *revision(int id){return doc(sql("SELECT body FROM revisions WHERE rev=%d",id));}
static J *read_file(const char *path){
    FILE *f=fopen(path,"rb");if(!f)return NULL;
    fseek(f,0,SEEK_END);long size=ftell(f);rewind(f);
    char *s=calloc(size+1,1);J *v=NULL;
    if(s&&fread(s,1,size,f)==(size_t)size)v=cJSON_Parse(s);
    free(s);fclose(f);return v;
}
int save_asset(const void *buf,int size){
    sqlite3_stmt *st=sql("INSERT INTO assets(data) VALUES(?)");
    sqlite3_bind_blob(st,1,buf,size,SQLITE_STATIC);
    return run(st)?(int)sqlite3_last_insert_rowid(db):0;
}
void *asset(int id,int *size){
    sqlite3_stmt *st=sql("SELECT data FROM assets WHERE id=%d",id);
    void *p=NULL;
    if(sqlite3_step(st)==SQLITE_ROW){
        *size=sqlite3_column_bytes(st,0);
        p=malloc(*size);if(p)memcpy(p,sqlite3_column_blob(st,0),*size);
    }
    sqlite3_finalize(st);return p;
}
static bool persist(J *s,int parent,const char *label){
    const char *id=str(s,"id");
    char *text=cJSON_PrintUnformatted(s);
    bool ok=run(sql("INSERT INTO revisions(campus,parent,label,body) VALUES(%Q,%d,%Q,%Q)",id,parent,label,text));
    free(text);
    if(!ok)return false;
    int head=(int)sqlite3_last_insert_rowid(db);
    return run(sql("INSERT OR REPLACE INTO campuses VALUES(%Q,%Q,%d)",id,str(s,"name"),head))&&
           run(sql("DELETE FROM redo WHERE campus=%Q",id));
}
static bool migrate(J *s){
    static Campus c;Building models[P+1];char names[P+1][64];
    if(!load(&c,"data/campus.tsv")||!refresh(&c,models))return false;
    aliases_read(names,c.places);
    for(int i=1;i<=c.places;i++){
        if(i>BASE){
            char path[80];model_path(path,i);FILE *f=fopen(path,"rb");if(!f)return false;
            fseek(f,0,SEEK_END);long size=ftell(f);rewind(f);
            if(size<1||size>MAX_MODEL){fclose(f);return false;}
            char *p=malloc(size);int k=p&&fread(p,1,size,f)==(size_t)size?save_asset(p,size):0;
            free(p);fclose(f);if(!k)return false;
            J *q=obj();Building b=models[i];
            add(q,"op",string("building_create"));add(q,"name",string(b.name));
            add(q,"asset",number(k));add(q,"format",string(b.format));
            add(q,"yaw",number(b.yaw));add(q,"width",number(b.width));
            for(int axis=0;axis<2;axis++){
                J *row=at(get(s,"affine"),axis);
                add(q,axis?"north":"east",number(at(row,0)->valuedouble*b.x+at(row,1)->valuedouble*b.z+at(row,2)->valuedouble));
            }
            const char *err=mutate(s,q);drop(q);if(err)return false;
        }
        if(*names[i])add(at(get(s,"buildings"),i-1),"alias",string(names[i]));
    }
    return true;
}
static J *empty_map(const char *id){
    J *s=obj();add(s,"id",string(id));add(s,"buildings",array());add(s,"roads",array());
    add(s,"decor",array());add(s,"environment",obj());
    add(s,"nextBuilding",number(1));add(s,"nextRoad",number(1));add(s,"nextDecor",number(1));
    return s;
}
static void seed_jinhua(void){
    if(scalar(sql("SELECT head FROM campuses WHERE id='jinhua'")))return;
    J *data=read_file("data/jinhua.geojson");
    if(!data)return;
    J *s=empty_map("jinhua"),*q=obj();
    add(q,"op",string("campus_create"));add(q,"name",string("西安工程大学金花校区"));
    const char *err=mutate(s,q);
    put(q,"op",string("campus_import_geojson"));add(q,"data",data);
    if(!err)err=mutate(s,q);
    if(err)fprintf(stderr,"金花校区导入失败 %s\n",err);
    else if(!run(sql("BEGIN IMMEDIATE"))||!persist(s,0,"金花校区 · OSM 与校图示意")||!run(sql("COMMIT"))){
        run(sql("ROLLBACK"));fprintf(stderr,"金花校区保存失败\n");
    }
    drop(q);drop(s);
}
bool database_open(void){
    if(sqlite3_open("data/campus.db",&db)!=SQLITE_OK)return false;
    sqlite3_busy_timeout(db,3000);
    if(sqlite3_exec(db,
        "PRAGMA journal_mode=WAL;PRAGMA synchronous=FULL;"
        "CREATE TABLE IF NOT EXISTS campuses(id TEXT PRIMARY KEY,name TEXT,head INTEGER);"
        "CREATE TABLE IF NOT EXISTS revisions(rev INTEGER PRIMARY KEY,campus TEXT,parent INTEGER,label TEXT,body TEXT,created TEXT DEFAULT CURRENT_TIMESTAMP);"
        "CREATE TABLE IF NOT EXISTS drafts(token TEXT PRIMARY KEY,campus TEXT,base INTEGER,body TEXT);"
        "CREATE TABLE IF NOT EXISTS redo(campus TEXT,rev INTEGER);"
        "CREATE TABLE IF NOT EXISTS assets(id INTEGER PRIMARY KEY,data BLOB);",NULL,NULL,NULL)!=SQLITE_OK)return false;
    if(!scalar(sql("SELECT head FROM campuses WHERE id='lintong'"))){
        J *s=read_file("data/lintong.json");
        bool ok=s&&run(sql("BEGIN IMMEDIATE"))&&migrate(s)&&persist(s,0,"临潼原始地图")&&run(sql("COMMIT"));
        drop(s);if(!ok){run(sql("ROLLBACK"));return false;}
    }
    seed_jinhua();
    return true;
}
static J *list(bool history,const char *id){
    sqlite3_stmt *st=history?sql("SELECT rev,label,parent,created FROM revisions WHERE campus=%Q ORDER BY rev DESC",id):
        sql("SELECT id,name,head FROM campuses ORDER BY rowid");
    J *rows=array();
    while(sqlite3_step(st)==SQLITE_ROW){
        J *r=obj();
        add(r,history?"revision":"id",history?number(sqlite3_column_int(st,0)):string((const char*)sqlite3_column_text(st,0)));
        add(r,"name",string((const char*)sqlite3_column_text(st,1)));
        add(r,history?"parent":"revision",number(sqlite3_column_int(st,2)));
        if(history)add(r,"utc",string((const char*)sqlite3_column_text(st,3)));
        push(rows,r);
    }
    sqlite3_finalize(st);return rows;
}
static J *diff(J *before,J *after){
    const char *sets[]={"buildings","roads","decor","boundary","environment","origin","name"};
    J *rows=array();
    for(int i=0;i<7;i++){
        J *a=get(before,sets[i]),*b=get(after,sets[i]);
        if(cJSON_Compare(a,b,1))continue;
        if(i>=3){push(rows,string(sets[i]));continue;}
        for(int pass=0;pass<2;pass++){
            J *x,*y;
            each(x,pass?b:a){
                each(y,pass?a:b)if(idof(x)==idof(y))break;
                if(y&&(pass||cJSON_Compare(x,y,1)))continue;
                J *r=obj();add(r,"kind",string(sets[i]));add(r,"id",number(idof(x)));
                add(r,"change",string(y?"update":pass?"add":"delete"));push(rows,r);
            }
        }
    }
    return rows;
}
static const char *check_generated(J *s,J *q){
    if(!cJSON_IsTrue(get(q,"requireConnected")))return NULL;
    J *check=obj();add(check,"op",string("graph_validate"));
    J *graph=query_map(s,check);drop(check);
    bool ok=num(graph,"components")==1&&len(get(graph,"access"))>=2&&
        !len(get(graph,"missingOrFarEntrance"));
    drop(graph);
    return ok?NULL:"生成路网未通过连通与入口检查，未保存";
}
static J *execute(J *q){
    const char *op=str(q,"op"),*id=get(q,"campus")?str(q,"campus"):"lintong",*token=str(q,"draft");
    if(eq(op,"campus_list"))return list(false,id);
    if(!*id||strlen(id)>48||strspn(id,"abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")!=strlen(id))
        return fail("校区 ID 仅限字母、数字、下划线或短横线");
    int head=scalar(sql("SELECT head FROM campuses WHERE id=%Q",id));
    if(eq(op,"campus_create")){
        if(head)return fail("校区 ID 已存在");
        J *s=empty_map(id);
        const char *error=mutate(s,q);
        if(!error)error=check_generated(s,q);
        bool ok=!error&&persist(s,0,"创建校区");drop(s);
        if(!ok)return fail(error?error:"创建校区失败");
        return list(false,id);
    }
    if(!head)return fail("校区不存在");
    if(eq(op,"history_list"))return list(true,id);
    if(get(q,"expected")&&num(q,"expected")!=head)return fail("地图已变化，请刷新后重试");
    J *r=obj(),*s=NULL;
    const char *err=NULL;
    if(eq(op,"version"))goto done;
    if(eq(op,"edit_begin")){
        if(*token){err="已有草稿";goto done;}
        J *t=doc(sql("SELECT json_quote(lower(hex(randomblob(16))))"));
        token=t->valuestring;
        if(!run(sql("INSERT INTO drafts SELECT %Q,campus,rev,body FROM revisions WHERE rev=%d",token,head)))err="无法创建草稿";
        add(r,"draft",t);goto done;
    }
    if(eq(op,"undo")||eq(op,"redo")||eq(op,"history_restore")){
        if(*token){err="请先提交或取消草稿";goto done;}
        int target;
        if(eq(op,"undo")){
            target=scalar(sql("SELECT parent FROM revisions WHERE rev=%d",head));
            if(!target||!run(sql("INSERT INTO redo VALUES(%Q,%d)",id,head)))err="没有可撤销版本";
        }else if(eq(op,"redo")){
            target=scalar(sql("SELECT rev FROM redo WHERE campus=%Q ORDER BY rowid DESC LIMIT 1",id));
            if(!target||!run(sql("DELETE FROM redo WHERE campus=%Q AND rev=%d",id,target)))err="没有可重做版本";
        }else{
            target=scalar(sql("SELECT rev FROM revisions WHERE campus=%Q AND rev=%d",id,get(q,"revision")?get(q,"revision")->valueint:0));
            if(!target){err="版本不存在";goto done;}
            s=revision(target);
            if(!persist(s,head,"恢复历史版本"))err="恢复失败";
            head=scalar(sql("SELECT head FROM campuses WHERE id=%Q",id));goto done;
        }
        if(!err){
            if(!run(sql("UPDATE campuses SET head=%d,name=(SELECT json_extract(body,'$.name') FROM revisions WHERE rev=%d) WHERE id=%Q",target,target,id)))err="写入失败";
            head=target;
        }
        goto done;
    }
    if(*token){
        int base=scalar(sql("SELECT base FROM drafts WHERE token=%Q AND campus=%Q",token,id));
        if(!base){err="草稿不存在";goto done;}
        if(eq(op,"edit_cancel")){
            if(!run(sql("DELETE FROM drafts WHERE token=%Q",token)))err="取消失败";
            goto done;
        }
        if(eq(op,"edit_commit")&&base!=head){err="草稿基线已过期，未覆盖其他人的修改";goto done;}
        s=doc(sql("SELECT body FROM drafts WHERE token=%Q",token));
        if(eq(op,"edit_diff")||eq(op,"edit_preview")){
            J *prev=revision(base);add(r,"changes",diff(prev,s));drop(prev);
            add(r,"base",number(base));
            if(eq(op,"edit_diff"))goto done;
        }
    }else s=revision(head);
    if(!s){err="无法读取地图";goto done;}
    if(eq(op,"campus_info")||eq(op,"campus_export")||eq(op,"edit_preview")){
        add(r,"state",s);s=NULL;goto done;
    }
    J *result=query_map(s,q);
    if(result){drop(r);drop(s);return result;}
    if(eq(op,"edit_commit")){
        if(!*token){err="需提供草稿";goto done;}
    }else if(eq(op,"batch")){
        J *ops=get(q,"operations"),*item;
        if(!cJSON_IsArray(ops)||!len(ops)||len(ops)>512){err="批量操作数量须为 1–512";goto done;}
        each(item,ops)if((err=mutate(s,item)))goto done;
    }else{
        if(eq(op,"road_node")){
            J *before=copy(get(s,"roads"));
            err=mutate(s,q);
            bool same=cJSON_Compare(before,get(s,"roads"),1);drop(before);
            if(err)goto done;
            if(same){add(r,"unchanged",cJSON_CreateTrue());goto done;}
        }else if((err=mutate(s,q)))goto done;
        if(eq(op,"campus_replace_geojson")&&(err=check_generated(s,q)))goto done;
        if(strstr(op,"_create")){
            const char *key=eq(op,"building_create")?"nextBuilding":eq(op,"road_create")?"nextRoad":"nextDecor";
            add(r,"id",number(num(s,key)-1));
        }
    }
    if(*token&&!eq(op,"edit_commit")){
        char *text=cJSON_PrintUnformatted(s);
        if(!run(sql("UPDATE drafts SET body=%Q WHERE token=%Q",text,token)))err="草稿写入失败";
        free(text);
    }else{
        if(!persist(s,head,*str(q,"label")?str(q,"label"):op))err="写入失败";
        if(*token&&!run(sql("DELETE FROM drafts WHERE token=%Q",token)))err="草稿提交失败";
        head=scalar(sql("SELECT head FROM campuses WHERE id=%Q",id));
    }
done:
    drop(s);
    if(err){drop(r);return fail(err);}
    add(r,"revision",number(head));return r;
}
J *dispatch(J *q){
    if(!cJSON_IsObject(q)||!run(sql("BEGIN")))return fail("无效请求或数据库忙");
    J *r=execute(q);
    if(get(r,"error"))run(sql("ROLLBACK"));
    else if(!run(sql("COMMIT"))){run(sql("ROLLBACK"));drop(r);return fail("保存失败");}
    return r;
}
