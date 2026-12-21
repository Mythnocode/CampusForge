#include "campus.h"
#include <stdio.h>
#include <string.h>
#include <math.h>
#include <ctype.h>
#include <stdlib.h>

static double distance(const Campus *c,int a,int b){
    Point p=c->points[a],q=c->points[b];
    return hypot(p.x-q.x,p.z-q.z);
}
static bool valid(const char *s){
    return !strpbrk(s,"\"\\") && !s[strcspn(s,"\x1b")];
}
bool load(Campus *c,const char *path){
    FILE *f=fopen(path,"r");
    if(!f)return false;
    int extra;
    if(fscanf(f,"%d%d%d%d",&c->count,&c->roads,&c->places,&extra)!=4 ||
       c->count<1||c->count>N||c->roads<0||c->roads>E||
       c->places<1||c->places>P||extra<0||extra>P-c->places)goto fail;
    c->total=c->places+extra;
    for(int i=0;i<c->count;i++){
        Point *p=c->points+i;
        if(fscanf(f,"%lf%lf",&p->x,&p->z)!=2||!isfinite(p->x)||!isfinite(p->z))goto fail;
        c->head[i]=-1;
    }
    c->lower_bound=1;
    for(int i=0;i<c->roads;i++){
        int a,b;
        Edge e={0};
        if(fscanf(f,"%d%d%lf%95s",&a,&b,&e.cost,e.name)!=4||
           a<0||a>=c->count||b<0||b>=c->count||!isfinite(e.cost)||e.cost<=0||!valid(e.name))goto fail;
        double d=distance(c,a,b);
        if(d>0)c->lower_bound=fmin(c->lower_bound,e.cost/d);
        e.to=b;e.next=c->head[a];c->edges[2*i]=e;c->head[a]=2*i;
        e.to=a;e.next=c->head[b];c->edges[2*i+1]=e;c->head[b]=2*i+1;
    }
    for(int i=1;i<=c->total;i++){
        Place *p=c->place+i;
        if(fscanf(f,"%d%95s%47s",&p->node,p->name,p->category)!=3||
           !valid(p->name)||!valid(p->category)||
           (i<=c->places?(p->node<0||p->node>=c->count):p->node!=-1))goto fail;
    }
    static const struct {const char *name,*text;} guide[]={
#define PLACE(name,text) {name,text},
#include "places.inc"
#undef PLACE
    };
    for(int i=1;i<=c->total;i++){
        Place *p=&c->place[i];
        p->description="";
        if(i<=c->places && i<=sizeof guide/sizeof guide[0] && !strcmp(p->name,guide[i-1].name))
            p->description=guide[i-1].text;
    }
    fclose(f);return true;
fail:
    fclose(f);return false;
}
static void fold(char *out,const char *s){
    while(*s)*out++=(char)tolower((unsigned char)*s++);
    *out=0;
}
bool matches(const Campus *c,int id,const char *query){
    char name[96],q[128],a[48],b[48];
    if(strlen(query)>=sizeof q)return false;
    fold(name,c->place[id].name);fold(q,query);
    char *dorm=strstr(q,"宿舍");
    if(dorm)memcpy(dorm,"公寓",6);
    if(strstr(name,q))return true;
    if(id>c->places)return false;
    if(strspn(q,"0123456789")==strlen(q)&&strtol(q,NULL,10)==id)return true;
    if(id==44&&(!strcmp(q,"雪松")||!strcmp(q,"松树")||!strcmp(q,"常青树")||!strcmp(q,"圣诞树")))return true;
    if(id==15&&!strcmp(q,"体育馆"))return true;
    if(id>=20&&id<=28){
        snprintf(a,sizeof a,"%d号公寓",id-19);
        snprintf(b,sizeof b,"公寓%d",id-19);
        return !strcmp(q,a)||!strcmp(q,b);
    }
    return false;
}

// A* uses the smallest metres per drawing unit across all edges.
// The triangle inequality then guarantees a consistent heuristic.
bool shortest(const Campus *c,int from,int to,bool astar,Route *r){
    *r=(Route){0};
    if(from<1||to<1||from>c->places||to>c->places)return false;
    int start=c->place[from].node,end=c->place[to].node;
    double dist[N],h[N];
    bool done[N]={false};
    int parent[N];
    for(int i=0;i<c->count;i++){
        dist[i]=INFINITY;
        h[i]=astar?distance(c,i,end)*c->lower_bound:0;
    }
    dist[start]=0;
    for(;;){
        int u=-1;
        double best=INFINITY;
        for(int i=0;i<c->count;i++)
            if(!done[i]&&dist[i]+h[i]<best){best=dist[i]+h[i];u=i;}
        if(u<0)return false;
        done[u]=true;r->visited++;
        if(u==end)break;
        for(int k=c->head[u];k!=-1;k=c->edges[k].next){
            const Edge *e=c->edges+k;
            if(!done[e->to]&&dist[u]+e->cost<dist[e->to]){
                dist[e->to]=dist[u]+e->cost;
                parent[e->to]=k;
            }
        }
    }
    r->meters=dist[end];
    // Both directions of each edge are stored consecutively.
    for(int u=end;;u=c->edges[parent[u]^1].to){
        r->path[r->length++]=u;
        if(u==start)break;
    }
    for(int i=0;i<r->length/2;i++){
        int j=r->length-1-i,tmp=r->path[i];
        r->path[i]=r->path[j];r->path[j]=tmp;
    }
    for(int i=1;i<r->length;i++){
        const Edge *e=c->edges+parent[r->path[i]];
        if(!r->steps||strcmp(r->name[r->steps-1],e->name))
            r->name[r->steps++]=e->name;
        r->cost[r->steps-1]+=e->cost;
    }
    return true;
}
