#include <stdlib.h>
#include <math.h>
#include <stdio.h>
#include <string.h>
#include "api.h"
#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif
#include "campus.h"

static double x(J *p){return cJSON_GetNumberValue(at(p,0));}
static double y(J *p){return cJSON_GetNumberValue(at(p,1));}
static J *pair(double a,double b){double p[]={a,b};return cJSON_CreateDoubleArray(p,2);}
static bool point(J *p){return cJSON_IsArray(p)&&len(p)==2&&fabs(x(p))<=50000&&fabs(y(p))<=50000;}
static bool polygon(J *p){
    if(!cJSON_IsArray(p)||len(p)<3||len(p)>1024)return false;
    double area=0;J *a;
    each(a,p){
        J *b=a->next?a->next:p->child;
        if(!point(a))return false;
        area+=x(a)*y(b)-x(b)*y(a);
    }
    return fabs(area)>.001;
}
static int inside(J *ring,double e,double n){
    int flag=0;J *a;
    each(a,ring){
        J *b=a->next?a->next:ring->child;
        if((y(a)>n)!=(y(b)>n)&&e<(x(b)-x(a))*(n-y(a))/(y(b)-y(a))+x(a))flag^=1;
    }
    return flag;
}
static bool safe(const char *v){
    if(!*v||strlen(v)>90||strpbrk(v,"<>\"\\&"))return false;
    for(;*v;v++)if((unsigned char)*v<32||*v==127)return false;
    return true;
}
static J *find(J *arr,int id){J *p;each(p,arr)if(idof(p)==id)return p;return NULL;}
static void fields(J *dest,J *src,const char *keys){
    J *v;each(v,src){
        if(!v->string||strlen(v->string)>40||strchr(v->string,' '))continue;
        char key[48];sprintf(key," %s ",v->string);
        if(strstr(keys,key))put(dest,v->string,copy(v));
    }
}
static bool between(J *j,const char *key,double lo,double hi){
    double v=num(j,key);return v>=lo&&v<=hi;
}
static int next(J *s,const char *key){
    int id=(int)num(s,key);put(s,key,number(id+1));return id;
}
static J *new_item(J *s,J *arr,const char *key){
    J *v=obj();add(v,"id",number(next(s,key)));push(arr,v);return v;
}
static double distance(J *a,J *b){return hypot(x(a)-x(b),y(a)-y(b));}
static bool color(const char *c){return strlen(c)==7&&*c=='#'&&strspn(c+1,"0123456789abcdefABCDEF")==6;}
static const char *campus_change(J *s,J *q){
    if(!get(s,"boundary")){
        add(s,"boundary",cJSON_Parse("[[-500,-500],[500,-500],[500,500],[-500,500]]"));
        add(s,"origin",pair(0,0));
    }
    fields(s,q," name boundary origin ");
    J *o=get(s,"origin");
    if(!safe(str(s,"name"))||!polygon(get(s,"boundary"))||!point(o)||fabs(x(o))>180||fabs(y(o))>=89)
        return "校区名称、边界或经纬度无效";
    return NULL;
}
static const char *building_change(J *s,J *q,const char *op){
    J *arr=get(s,"buildings"),*b=find(arr,idof(q));
    if(eq(op,"building_create")){
        if(len(arr)>=P-16)return "建筑数量达到上限";
        b=new_item(s,arr,"nextBuilding");
        add(b,"width",number(32));add(b,"height",number(15));add(b,"depth",number(20));
        add(b,"yaw",number(0));add(b,"category",string("自建建筑"));
    }else if(!b)return "建筑不存在";
    else if(eq(op,"building_delete")){
        drop(cJSON_DetachItemViaPointer(arr,b));return NULL;
    }else if(!eq(op,"building_update")&&!eq(op,"building_move")&&!eq(op,"building_rotate")&&
       !eq(op,"building_resize")&&!eq(op,"building_set_material")&&!eq(op,"building_set_entrance")&&!eq(op,"building_import_model"))return "未知建筑操作";
    double oldE=num(b,"east"),oldN=num(b,"north");
    fields(b,q," name category alias east north width depth height yaw color entrance asset format footprint facade ");
    if(get(q,"de"))put(b,"east",number(oldE+num(q,"de")));
    if(get(q,"dn"))put(b,"north",number(oldN+num(q,"dn")));
    double e=num(b,"east"),n=num(b,"north");
    if(!isfinite(e)||!isfinite(n)||fabs(e)>50000||fabs(n)>50000||
       !between(b,"width",.01,5000)||!between(b,"depth",.01,5000)||!between(b,"height",.01,2000)||
       !between(b,"yaw",-360,360))return "坐标、尺寸或朝向无效";
    if(!safe(str(b,"name"))||!safe(str(b,"category"))||(*str(b,"alias")&&!safe(str(b,"alias")))||
       (get(b,"color")&&!color(str(b,"color"))))return "名称、别名或颜色无效";
    J *v;each(v,arr)if(v!=b){
        if(eq(str(v,"name"),str(b,"name"))||eq(str(v,"alias"),str(b,"name"))||
           (*str(b,"alias")&&(eq(str(v,"name"),str(b,"alias"))||eq(str(v,"alias"),str(b,"alias")))))return "建筑名称或别名重复";
    }
    J *fac=get(b,"facade");
    if(fac){
        const char *style=str(fac,"style"),*source=str(fac,"source");
        if(!cJSON_IsObject(fac)||!between(fac,"floors",1,40)||floor(num(fac,"floors"))!=num(fac,"floors")||
           !between(fac,"pitch",1.5,10)||!color(str(fac,"trim"))||!color(str(fac,"glass"))||
           !(eq(style,"piers")||eq(style,"ribbon")||eq(style,"regular"))||
           strncmp(source,"https://",8)||strlen(source)>1024||strpbrk(source,"\r\n\t"))
            return "照片立面参数无效";
    }
    if(get(b,"asset")){
        if(!between(b,"asset",1,2147483647)||(!eq(str(b,"format"),"glb")&&!eq(str(b,"format"),"obj")))return "模型参数无效";
        if(get(q,"asset")){
            int size;void *buf=asset(get(b,"asset")->valueint,&size);
            if(!buf)return "模型资源不存在";
            bool glb=size>=12&&!memcmp(buf,"glTF",4);free(buf);
            if(glb!=eq(str(b,"format"),"glb"))return "模型格式不匹配";
        }
    }
    if(get(q,"footprint")){
        if(!cJSON_IsArray(get(b,"footprint"))||!len(get(b,"footprint")))return "轮廓需为多边形数组";
        each(v,get(b,"footprint"))if(!polygon(v))return "轮廓无效";
    }
    J *p=get(b,"entrance");
    if(p&&!point(p))return "入口坐标无效";
    if(p&&!get(q,"entrance")&&isfinite(oldE)&&isfinite(oldN)&&(oldE!=e||oldN!=n))
        put(b,"entrance",pair(x(p)+e-oldE,y(p)+n-oldN));
    return NULL;
}
static const char *road_change(J *s,J *q,const char *op){
    J *roads=get(s,"roads"),*r=find(roads,idof(q));
    put(s,"editedRoads",cJSON_CreateTrue());
    if(eq(op,"road_create")||eq(op,"road_connect")){
        r=new_item(s,roads,"nextRoad");
        add(r,"width",number(4));add(r,"name",string("校园支路"));
    }else if(!r)return "道路不存在";
    else if(eq(op,"road_delete")){drop(cJSON_DetachItemViaPointer(roads,r));return NULL;}
    else if(eq(op,"road_split")){
        double t=get(q,"fraction")?num(q,"fraction"):.5;
        if(!(t>0&&t<1)||len(roads)>=E)return "拆分比例或道路数量无效";
        J *a=get(r,"a"),*b=get(r,"b"),*m=pair(x(a)+(x(b)-x(a))*t,y(a)+(y(b)-y(a))*t);
        J *other=copy(r);double d=num(r,"meters");
        put(other,"id",number(next(s,"nextRoad")));put(other,"a",copy(m));put(other,"meters",number(d*(1-t)));
        put(r,"b",m);put(r,"meters",number(d*t));push(roads,other);return NULL;
    }else if(!eq(op,"road_update")&&!eq(op,"road_snap"))return "未知道路操作";
    if(len(roads)>E)return "道路数量超过上限";
    fields(r,q," a b width name ");
    if(!point(get(r,"a"))||!point(get(r,"b"))||!safe(str(r,"name"))||!between(r,"width",.1,200))return "道路参数无效";
    if(get(q,"snap")||eq(op,"road_snap")){
        for(int i=0;i<2;i++){
            const char *key=i?"b":"a";
            double best=get(q,"snap")?num(q,"snap"):3;
            J *target=NULL,*v;
            each(v,roads)if(v!=r)for(int j=0;j<2;j++){
                J *p=get(v,j?"b":"a");double d=distance(p,get(r,key));
                if(d<best){best=d;target=p;}
            }
            if(target)put(r,key,copy(target));
        }
    }
    double d=distance(get(r,"a"),get(r,"b"));
    if(d<.001)return "道路端点重合";
    if(get(q,"a")||get(q,"b")||get(q,"snap")||eq(op,"road_snap"))put(r,"meters",number(d));
    return NULL;
}
#include "gis.inc"
const char *mutate(J *s,J *q){
    const char *op=str(q,"op");
    if(eq(op,"campus_import_geojson"))return import_geojson(s,get(q,"data"));
    if(eq(op,"road_node"))return node_roads(s,false);
    if(eq(op,"campus_replace_geojson")){
        put(s,"buildings",array());put(s,"roads",array());put(s,"decor",array());
        put(s,"nextBuilding",number(1));put(s,"nextRoad",number(1));put(s,"nextDecor",number(1));
        cJSON_DeleteItemFromObjectCaseSensitive(s,"editedRoads");
        const char *err=campus_change(s,q);
        return err?err:import_geojson(s,get(q,"data"));
    }
    if(eq(op,"campus_create")&&get(s,"name"))return "不能嵌套创建校区";
    if(eq(op,"campus_create")&&get(q,"data")){
        const char *err=campus_change(s,q);
        return err?err:import_geojson(s,get(q,"data"));
    }
    if(eq(op,"campus_create")||eq(op,"campus_update")||eq(op,"campus_set_boundary"))return campus_change(s,q);
    if(!strncmp(op,"building_",9))return building_change(s,q,op);
    if(!strncmp(op,"road_",5))return road_change(s,q,op);
    if(eq(op,"environment_update")){
        J *env=get(s,"environment");fields(env,q," season period weather density ");
        if((get(env,"season")&&!between(env,"season",0,3))||(get(env,"period")&&!between(env,"period",0,2))||
          (get(env,"weather")&&!between(env,"weather",0,4))||(get(env,"density")&&!between(env,"density",0,100)))return "环境参数超出范围";
        return NULL;
    }
    if(eq(op,"decor_create")||eq(op,"decor_update")||eq(op,"decor_delete")){
        J *arr=get(s,"decor"),*v=find(arr,idof(q));
        if(eq(op,"decor_create")){
            if(len(arr)>=1500)return "场景物件过多";
            v=new_item(s,arr,"nextDecor");add(v,"size",number(6));
        }else if(!v)return "物件不存在";
        else if(eq(op,"decor_delete")){drop(cJSON_DetachItemViaPointer(arr,v));return NULL;}
        fields(v,q," kind east north size ");
        if(!(eq(str(v,"kind"),"tree")||eq(str(v,"kind"),"water")||eq(str(v,"kind"),"grass"))||
           !between(v,"size",.2,500)||!between(v,"east",-50000,50000)||!between(v,"north",-50000,50000))return "物件参数无效";
        return NULL;
    }
    return "未知操作";
}
#include "query.inc"
