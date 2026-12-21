#include <windows.h>
#include <shellapi.h>
#include <math.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>
#include "buildings.h"
#include "api.h"

bool edit_line(Campus *,char *,int);
static Campus menu;
static char campus[50]="lintong",draft[40],title[100];
static int head,from,to;
static bool astar;
static J *request(const char *op){
    J *q=obj();add(q,"op",string(op));add(q,"campus",string(campus));
    if(*draft)add(q,"draft",string(draft));
    return q;
}
static void show(J *r){
    if(get(r,"error"))puts(str(r,"error"));
    else{char *text=cJSON_PrintUnformatted(r);puts(text);free(text);}
    drop(r);
}
void catalog(Campus *c){
    J *version=call(request("version"));
    int rev=get(version,"revision")?get(version,"revision")->valueint:0;
    drop(version);
    if((rev==head&&!*draft)||!rev)return;
    J *r=call(request("campus_info")),*s=get(r,"state"),*b;
    if(!s&&*draft&&eq(str(r,"error"),"草稿不存在")){draft[0]=0;head=0;}
    if(s){
        head=rev;c->places=0;
        snprintf(title,sizeof title,"%s",str(s,"name"));
        each(b,get(s,"buildings")){
            Place *p=c->place+(++c->places);
            snprintf(p->name,sizeof p->name,"%s",str(b,"name"));
            snprintf(p->category,sizeof p->category,"#%d %s",idof(b),str(b,"category"));
        }
        c->total=c->places;
        each(b,get(s,"roads")){
            const char *name=str(b,"name");int i=c->places+1;
            while(i<=c->total&&!eq(name,c->place[i].name))i++;
            if(i>c->total&&i<=P){
                strcpy(c->place[++c->total].name,name);
                strcpy(c->place[i].category,"道路");
            }
        }
    }
    drop(r);
}
static J *key(const char *arg){
    if(!arg)return number(0);
    return strspn(arg,"0123456789")==strlen(arg)?number(atoi(arg)):string(arg);
}
static void web(const char *mode){
    char url[512];
    int n=snprintf(url,sizeof url,URL "?campus=%s&draft=%s%s",campus,draft,mode);
    if(!*mode&&from)snprintf(url+n,sizeof url-n,"&from=%d&to=%d&algo=%s",from,to,astar?"astar":"dijkstra");
    puts(url);fflush(stdout);ShellExecuteA(NULL,"open",url,NULL,NULL,SW_SHOWNORMAL);
}
static void route(const char *a,const char *b,bool star){
    J *q=request("route_plan");add(q,"from",key(a));add(q,"to",key(b));add(q,"algo",string(star?"astar":"dijkstra"));
    J *r=call(q),*v;
    if(get(r,"error")){show(r);return;}
    from=(int)num(r,"from");to=(int)num(r,"to");astar=star;
    printf("\n  ● %s\n",a);
    each(v,get(r,"steps"))printf("  │ %s  %.1f 米\n",str(v,"name"),num(v,"cost"));
    printf("  ◎ %s\n  %.1f 米 · 约 %.0f 分钟 · %s · 访问 %d 个节点\n",b,num(r,"meters"),ceil(num(r,"meters")/72),star?"A*":"Dijkstra",(int)num(r,"visited"));drop(r);
}
static void ascii_map(void){
    J *r=call(request("campus_info")),*s=get(r,"state"),*p;
    if(!s){show(r);return;}
    char g[22][65];memset(g,' ',sizeof g);
    double l=1e6,h=-1e6,t=-1e6,d=1e6;
    each(p,get(s,"boundary")){
        double e=at(p,0)->valuedouble,n=at(p,1)->valuedouble;
        l=fmin(l,e);h=fmax(h,e);t=fmax(t,n);d=fmin(d,n);
    }
    each(p,get(s,"roads"))for(int k=0;k<=80;k++){
        J *a=get(p,"a"),*b=get(p,"b");
        double f=k/80.;
        int x=(int)((at(a,0)->valuedouble*(1-f)+at(b,0)->valuedouble*f-l)*61/(h-l));
        int y=(int)((t-at(a,1)->valuedouble*(1-f)-at(b,1)->valuedouble*f)*21/(t-d));
        if(x>=0&&x<64&&y>=0&&y<22)g[y][x]='.';
    }
    each(p,get(s,"buildings")){
        int x=(int)((num(p,"east")-l)*61/(h-l)),y=(int)((t-num(p,"north"))*21/(t-d));
        char label[16];int size=snprintf(label,sizeof label,"%d",idof(p));
        if(x>=0&&x+size<=64&&y>=0&&y<22)memcpy(g[y]+x,label,size);
    }
    puts("  ↑ 北");for(int i=0;i<22;i++){g[i][64]=0;puts(g[i]);}drop(r);
}
static void help(void){
    puts("  /route 北门 图书馆 [astar]    /web 打开地图   /map 字符地图\n"
         "  /search 关键词   /buildings   /manage 编号 别名   /tour\n"
         "  /campus [ID]    /new ID 名称 经度 纬度   /edit 编辑器\n"
         "  /add [文件]   /move ID 东移米 北移米   /rename ID 名称\n"
         "  /api 配置模型  /api status 查看配置  /api test 测试连接\n"
         "  /ai 创建西安工程大学金花校区  （自动生成整个三维校园，需 Node.js）\n"
         "  /generate 学校校区名 [校区ID] [参考图.png] [--replace] [--photos]  一键生成（照片发给已配置模型）\n"
         "  /ai 指令（发送建筑摘要至已配置模型，生成新草稿）\n"
         "  /import GeoJSON路径（空校区）  /node 拆分路口\n"
         "  /road 名称 东1 北1 东2 北2    /check 检查路网\n"
         "  /begin   /preview   /attach 草稿码   /diff   /commit   /cancel\n"
         "  /history  /restore 版本号  /undo  /redo  /rpc JSON  /exit");
}
static bool path_like(const char *s){
    size_t n=strlen(s);
    return n>4&&(!_stricmp(s+n-4,".png")||!_stricmp(s+n-4,".jpg")||!_stricmp(s+n-5,".jpeg"));
}
static bool ascii_id(const char *s){
    size_t n=strlen(s);
    if(!n||n>48)return false;
    for(size_t i=0;i<n;i++)if(!(isalnum((unsigned char)s[i])||s[i]=='_'||s[i]=='-'))return false;
    return true;
}
static bool create_intent(const char *p){
    bool verb=strstr(p,"制作")||strstr(p,"创建")||strstr(p,"生成")||strstr(p,"新建")||strstr(p,"搭建")||
        strstr(p,"建一个")||strstr(p,"做一个")||strstr(p,"重建")||strstr(p,"重新生成");
    bool noun=strstr(p,"校区")||strstr(p,"大学")||strstr(p,"学院")||strstr(p,"校园");
    return verb&&noun;
}
static void run_generator(const char *name,const char *campus_arg,const char *image,bool replace,bool photos){
    if(*draft){puts("请先结束当前草稿");return;}
    if(!*name){puts("请提供学校或校区名称，例如 /generate 西安工程大学金花校区");return;}
    char tmp[MAX_PATH],req[MAX_PATH];
    GetTempPathA(MAX_PATH,tmp);
    snprintf(req,sizeof req,"%sxpu-gen-%lu.json",tmp,(unsigned long)GetCurrentProcessId());
    FILE *f=fopen(req,"wb");
    if(!f){puts("无法创建临时请求文件");return;}
    J *q=obj();add(q,"name",string(name));
    if(*campus_arg)add(q,"campus",string(campus_arg));
    if(*image)add(q,"referenceImage",string(image));
    if(photos)add(q,"photos",cJSON_CreateTrue());
    if(replace)add(q,"replace",cJSON_CreateTrue());
    char *text=cJSON_PrintUnformatted(q);fwrite(text,1,strlen(text),f);free(text);drop(q);fclose(f);
    char exe[MAX_PATH],root[MAX_PATH]="";GetModuleFileNameA(NULL,exe,MAX_PATH);
    char *s1=strrchr(exe,'\\');if(s1)*s1=0;
    char *s2=strrchr(exe,'\\');if(s2){*s2=0;snprintf(root,sizeof root,"%s",exe);}else snprintf(root,sizeof root,".");
    char cmd[4096];
    snprintf(cmd,sizeof cmd,"node \"%s\\mcp\\generator-cli.mjs\" --request \"%s\" 2>&1",root,req);
    FILE *p=_popen(cmd,"r");
    if(!p){puts("无法启动生成器（需要 Node.js）");remove(req);return;}
    char buf[32768];bool got=false,failed=false;
    while(fgets(buf,sizeof buf,p)){
        if(!strncmp(buf,"@@STEP ",7)){
            J *s=cJSON_Parse(buf+7);
            if(s){bool ok=!get(s,"ok")||get(s,"ok")->valueint;if(!ok)failed=true;printf("  %s %s",ok?"✓":"✗",str(s,"label"));
                if(*str(s,"detail"))printf(" — %s",str(s,"detail"));
                if(get(s,"ms"))printf(" (%dms)",(int)num(s,"ms"));
                puts("");drop(s);}
        }else if(!strncmp(buf,"@@RESULT ",9)){
            J *r=cJSON_Parse(buf+9);
            if(r&&*str(r,"campus")){strncpy(campus,str(r,"campus"),49);campus[49]=0;head=0;from=0;got=true;}
            drop(r);
        }else if(!strncmp(buf,"@@ERROR ",8)){
            J *e=cJSON_Parse(buf+8);if(!failed)puts(str(e,"message"));drop(e);got=true;
        }else{
            fputs(buf,stdout);
        }
    }
    int rc=_pclose(p);remove(req);
    if(!got&&rc!=0)puts("生成失败：请确认已安装 Node.js 且 mcp/node_modules 依赖完整");
}
static bool api_input(const char *label,char *value,int size,bool secret){
    printf("%s",label);fflush(stdout);
    HANDLE h=GetStdHandle(STD_INPUT_HANDLE);DWORD mode,n;
    if(GetConsoleMode(h,&mode)){
        wchar_t w[4096]={0};
        if(secret&&!SetConsoleMode(h,mode&~ENABLE_ECHO_INPUT))return false;
        BOOL ok=ReadConsoleW(h,w,4095,&n,NULL);
        if(secret){SetConsoleMode(h,mode);puts("");}
        w[wcscspn(w,L"\r\n")]=0;
        if(!ok||!n||!WideCharToMultiByte(CP_UTF8,0,w,-1,value,size,NULL,NULL))return false;
    }else{
        if(!fgets(value,size,stdin)||!strchr(value,'\n'))return false;
        value[strcspn(value,"\r\n")]=0;
    }
    return true;
}
static void command(char *line){
    line[strcspn(line,"\r\n")]=0;
    if(eq(line,"/api test")){show(call(request("ai_test")));return;}
    if(eq(line,"/api status")){show(call(request("ai_config")));return;}
    if(eq(line,"/api")){
        show(call(request("ai_config")));
        char url[2048],model[256],key[4096];
        if(!api_input("Chat Completions URL（空行取消）> ",url,sizeof url,false)||!*url||
           !api_input("模型 ID > ",model,sizeof model,false)||!*model||
           !api_input("API Key（隐藏，同地址留空保留，- 清除）> ",key,sizeof key,true))return;
        J *q=request("ai_save");add(q,"url",string(url));add(q,"model",string(model));
        if(eq(key,"-"))add(q,"clear",cJSON_CreateTrue());else add(q,"key",string(key));
        SecureZeroMemory(key,sizeof key);show(call(q));return;
    }
    line[strcspn(line,"\r\n")]=0;
    if(!strncmp(line,"/ai ",4)){
        const char *prompt=line+4;while(*prompt==' ')prompt++;
        if(create_intent(prompt)||(!strchr(prompt,' ')&&strlen(prompt)>6&&!strcmp(prompt+strlen(prompt)-6,"校区"))){
            char tmp[2048],name[512]="",cid[64]="",image[512]="";strncpy(tmp,prompt,sizeof tmp-1);tmp[sizeof tmp-1]=0;
            bool replace=strstr(prompt,"重建")||strstr(prompt,"重新生成")||strstr(prompt,"覆盖");
            char *toks[64];int nt=0;
            for(char *t=strtok(tmp," \t");t&&nt<64;t=strtok(NULL," \t"))toks[nt++]=t;
            if(nt){
                char *first=toks[0];
                const char *verbs[]={"请帮我","帮我","请","创建整个","创建","生成整个","生成","新建","搭建","重新生成","重建","做一个","建一个","整个","一个","制作","为我","帮忙"};
                bool again=true;
                while(again){again=false;for(size_t vi=0;vi<sizeof verbs/sizeof *verbs;vi++){size_t vl=strlen(verbs[vi]);
                    if(!strncmp(first,verbs[vi],vl)&&strlen(first)>vl){first+=vl;again=true;break;}}}
                snprintf(name,sizeof name,"%s",first);
                for(int i=1;i<nt;i++){
                    if(strstr(toks[i],"参考图")||strstr(toks[i],"参考地图")||strstr(toks[i],"平面图"))continue;
                    if(path_like(toks[i]))snprintf(image,sizeof image,"%s",toks[i]);
                    else if(!*cid&&ascii_id(toks[i]))snprintf(cid,sizeof cid,"%s",toks[i]);
                    else{strncat(name," ",sizeof name-strlen(name)-1);strncat(name,toks[i],sizeof name-strlen(name)-1);}
                }
            }
            char *end=strstr(name,"校区");
            if(end)end[strlen("校区")]=0;
            run_generator(name,cid,image,replace,false);return;
        }
        if(*draft){puts("请先结束当前草稿");return;}
        J *q=request("ai_plan");add(q,"prompt",string(line+4));
        J *plan=call(q);
        if(get(plan,"error")||!len(get(plan,"operations"))){show(plan);return;}
        q=request("edit_begin");add(q,"expected",copy(get(plan,"revision")));
        J *r=call(q);
        if(!*str(r,"draft")){drop(plan);show(r);return;}
        strcpy(draft,str(r,"draft"));drop(r);
        q=request("batch");add(q,"operations",copy(get(plan,"operations")));
        show(plan);show(call(q));head=0;
        puts("草稿已打开，/diff 核对，/preview 预览，/commit 提交或 /cancel 放弃");return;
    }
    if(!strncmp(line,"/generate ",10)){
        char tmp[2048],name[512]="",cid[64]="",image[512]="";strncpy(tmp,line+10,sizeof tmp-1);tmp[sizeof tmp-1]=0;
        bool replace=false,photos=false;char *toks[64];int nt=0;
        for(char *t=strtok(tmp," \t");t&&nt<64;t=strtok(NULL," \t"))toks[nt++]=t;
        for(int i=0;i<nt;i++){
            if(!strcmp(toks[i],"--photos")){photos=true;continue;}
            if(!strcmp(toks[i],"--replace")){replace=true;continue;}
            if(path_like(toks[i])){snprintf(image,sizeof image,"%s",toks[i]);continue;}
            if(i>0&&!*cid&&ascii_id(toks[i])){snprintf(cid,sizeof cid,"%s",toks[i]);continue;}
            if(*name)strncat(name," ",sizeof name-strlen(name)-1);
            strncat(name,toks[i],sizeof name-strlen(name)-1);
        }
        run_generator(name,cid,image,replace,photos);return;
    }
    if(!strncmp(line,"/import ",8)){
        char *path=line+8;while(*path==' ')path++;
        if(*path=='"'){path++;path[strcspn(path,"\"")]=0;}
        wchar_t wide[2048];
        FILE *file=MultiByteToWideChar(CP_UTF8,0,path,-1,wide,2048)?_wfopen(wide,L"rb"):NULL;
        if(!file){puts("无法打开 GeoJSON 文件");return;}
        long n=fseek(file,0,SEEK_END)?-1:ftell(file);rewind(file);
        char *buf=n>0&&n<=8*1024*1024?malloc(n+1):NULL;
        J *data=NULL;
        if(buf&&fread(buf,1,n,file)==(size_t)n){buf[n]=0;data=cJSON_ParseWithOpts(buf,NULL,1);}
        fclose(file);free(buf);
        if(!data){puts("需要有效的 UTF-8 GeoJSON，最大 8 MB");return;}
        J *q=request("campus_import_geojson");add(q,"data",data);
        show(call(q));head=0;return;
    }
    if(!strncmp(line,"/rpc ",5)){
        J *q=cJSON_Parse(line+5);
        if(!cJSON_IsObject(q)){drop(q);puts("请输入 JSON 对象");return;}
        put(q,"campus",string(campus));if(*draft)put(q,"draft",string(draft));
        show(call(q));head=0;return;
    }
    if(!strncmp(line,"/add",4)&&(!line[4]||line[4]==' ')){
        char *path=line+4;while(*path==' ')path++;
        if(*path=='"'){path++;path[strcspn(path,"\"")]=0;}
        if(*path&&!stage_model(path)){puts("请选择 GLB/OBJ，最大 12 MB");return;}
        web(*path?"&studio=1&add=preview":"&studio=1&add=1");return;
    }
    const char *sep=" \t";char *cmd=strtok(line,sep);if(!cmd)return;
    char *a=strtok(NULL,sep),*b=strtok(NULL,sep),*c=strtok(NULL,sep),*d=strtok(NULL,sep),*e=strtok(NULL,sep);
    if(eq(cmd,"/attach")&&a&&strlen(a)==32&&!*draft){
        J *q=request("campus_info");add(q,"draft",string(a));J *r=call(q);
        if(get(r,"state")){strcpy(draft,a);head=0;puts("已连接草稿");}else puts("请检查校区和草稿码");drop(r);return;
    }
    if(eq(cmd,"/help")){help();return;}
    if(eq(cmd,"/map")){ascii_map();return;}
    if(eq(cmd,"/web")||eq(cmd,"/edit")||eq(cmd,"/preview")){web(eq(cmd,"/web")?"":"&studio=1");return;}
    if(eq(cmd,"/route")){route(a,b,c&&eq(c,"astar"));return;}
    if(eq(cmd,"/tour")){
        if(!eq(campus,"lintong")){puts("请用 /route 指定游览点");return;}
        const char *ids[]={"1","4","15","44","19"};
        for(int i=0;i<4;i++)route(ids[i],ids[i+1],false);
        return;
    }
    if(eq(cmd,"/campus")&&a){
        if(*draft){puts("请先提交或取消草稿");return;}
        J *q=request("version");put(q,"campus",string(a));J *r=call(q);
        if(get(r,"error")){show(r);return;}
        strcpy(campus,a);head=from=0;drop(r);return;
    }
    if(eq(cmd,"/search")||eq(cmd,"/buildings")||(eq(cmd,"/manage")&&!a)){
        J *q=request(eq(cmd,"/search")?"search":"building_list");
        if(a)add(q,"query",string(a));
        J *r=call(q),*v;
        if(get(r,"error")){show(r);return;}
        each(v,r)printf("  %03d  %s  %s  %s\n",idof(v),str(v,"category"),str(v,"name"),str(v,"alias"));
        if(!len(r))puts("  无匹配结果");
        drop(r);return;
    }
    J *q=NULL;
    if(eq(cmd,"/new")&&d&&!*draft){
        q=request("campus_create");put(q,"campus",string(a));add(q,"name",string(b));
        double ll[]={atof(c),atof(d)};add(q,"origin",cJSON_CreateDoubleArray(ll,2));
    }else if((eq(cmd,"/rename")||eq(cmd,"/manage"))&&b){
        q=request("building_update");add(q,"id",number(atoi(a)));
        if(eq(cmd,"/rename"))add(q,"name",string(b));else add(q,"alias",string(eq(b,"-")?"":b));
    }else if(eq(cmd,"/move")&&c){
        q=request("building_move");add(q,"id",number(atoi(a)));add(q,"de",number(atof(b)));add(q,"dn",number(atof(c)));
    }else if(eq(cmd,"/road")&&e){
        q=request("road_create");add(q,"name",string(a));
        double points[]={atof(b),atof(c),atof(d),atof(e)};
        add(q,"a",cJSON_CreateDoubleArray(points,2));add(q,"b",cJSON_CreateDoubleArray(points+2,2));
    }else{
        const char *commands[]={"/campus","/begin","/commit","/cancel","/diff","/history","/restore","/undo","/redo","/check","/node"};
        const char *ops[]={"campus_list","edit_begin","edit_commit","edit_cancel","edit_diff","history_list","history_restore","undo","redo","graph_validate","road_node"};
        for(int i=0;i<11;i++)if(eq(cmd,commands[i]))q=request(ops[i]);
        if(!q){puts("请检查命令和参数，输入 /help");return;}
        if(eq(cmd,"/restore")&&a)add(q,"revision",number(atoi(a)));
    }
    J *r=call(q);
    if(!get(r,"error")){
        if(eq(cmd,"/begin"))strcpy(draft,str(r,"draft"));
        if(eq(cmd,"/commit")||eq(cmd,"/cancel"))draft[0]=0;
        if(eq(cmd,"/new")){strcpy(campus,a);from=0;}
        head=0;
    }
    show(r);
}
int main(int argc,char **argv){
    SetConsoleOutputCP(CP_UTF8);
    HANDLE out=GetStdHandle(STD_OUTPUT_HANDLE);DWORD mode;
    bool color=GetConsoleMode(out,&mode)&&SetConsoleMode(out,mode|4);
    if(!start_server()){fprintf(stderr,"无法启动服务，请检查 data 与 8876 端口\n");return 1;}
    catalog(&menu);
    if(!head){fprintf(stderr,"无法连接 CampusForge 服务\n");return 1;}
    if(argc>1){
        if(eq(argv[1],"--web"))web("");
        else if(eq(argv[1],"--editor"))web("&studio=1");
        else puts(URL);
        fflush(stdout);Sleep(INFINITE);return 0;
    }
    printf("%s\n  █   █  ████   █   █    CampusForge  /  XPU\n   █ █   █   █  █   █\n    █    ████   █   █    西安工程大学\n   █ █   █      █   █    CLI  ·  Vue  ·  MCP\n  █   █  █       ███     " URL "%s\n\n",color?"\033[38;5;79m":"",color?"\033[0m":"");
    char line[8192];
    for(;;){
        catalog(&menu);
        printf("\n  %s  /  %s  ·  v%d  ·  %d 个地点%s\n",title,campus,head,menu.places,*draft?"   [草稿]":"");
        fflush(stdout);
        if(!edit_line(&menu,line,sizeof line))break;
        line[strcspn(line,"\r\n")]=0;
        if(eq(line,"/exit")||eq(line,"/quit"))break;
        command(line);
    }
    return 0;
}
