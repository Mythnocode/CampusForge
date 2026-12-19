// Graph is rebuilt from the requested snapshot, including unpublished drafts.
// Never treat a user-facing building id as an array index after deletion.
static Campus graph;
static J *by_index[P+1];
static int node(double e,double n){
    for(int i=0;i<graph.count;i++)
        if(hypot(graph.points[i].x-e,graph.points[i].z-n)<.0001)return i;
    if(graph.count==N)return -1;
    graph.points[graph.count]=(Point){e,n};graph.head[graph.count]=-1;
    return graph.count++;
}
static bool build(J *s){
    graph.places=graph.count=graph.roads=0;graph.lower_bound=1;
    J *v;
    each(v,get(s,"roads")){
        J *p=get(v,"a"),*q=get(v,"b");
        int a=node(x(p),y(p)),b=node(x(q),y(q));
        if(a<0||b<0||graph.roads>=E)return false;
        double d=num(v,"meters");
        graph.lower_bound=fmin(graph.lower_bound,d/distance(p,q));
        int k=graph.roads++*2;
        for(int j=0;j<2;j++){
            int u=j?b:a;
            Edge *edge=graph.edges+k+j;
            *edge=(Edge){.to=j?a:b,.next=graph.head[u],.cost=d};
            snprintf(edge->name,sizeof edge->name,"%s",str(v,"name"));graph.head[u]=k+j;
        }
    }
    each(v,get(s,"buildings")){
        int i=++graph.places;by_index[i]=v;
        Place *p=graph.place+i;p->node=-1;
        snprintf(p->name,sizeof p->name,"%s",str(v,"name"));
        J *ent=get(v,"entrance");
        double e=ent?x(ent):num(v,"east"),n=ent?y(ent):num(v,"north"),best=INFINITY;
        for(int j=0;j<graph.count;j++){
            double d=hypot(graph.points[j].x-e,graph.points[j].z-n);
            if(d<best){p->node=j;best=d;}
        }
    }
    graph.total=graph.places;
    return true;
}
static int lookup(J *key){
    const char *name=cJSON_GetStringValue(key);
    int found=0,hits=0;
    for(int i=1;i<=graph.places;i++){
        J *v=by_index[i];
        if(cJSON_IsNumber(key)&&idof(v)==key->valuedouble)return i;
        if(name&&*name){
            if(eq(name,str(v,"name"))||eq(name,str(v,"alias")))return i;
            if(strstr(str(v,"name"),name)){found=i;hits++;}
        }
    }
    return hits==1?found:0;
}
static J *route(J *q){
    int a=lookup(get(q,"from")),b=lookup(get(q,"to"));Route path;
    if(!a||!b)return fail("请检查地点名称或使用唯一编号");
    if(!graph.count||!shortest(&graph,a,b,eq(str(q,"algo"),"astar"),&path))return fail("路网未连接");
    J *r=obj(),*steps=array(),*points=array();
    add(r,"path",points);add(r,"steps",steps);add(r,"meters",number(path.meters));add(r,"visited",number(path.visited));
    add(r,"from",number(idof(by_index[a])));add(r,"to",number(idof(by_index[b])));
    for(int i=0;i<path.length;i++){
        Point p=graph.points[path.path[i]];push(points,pair(p.x,p.z));
    }
    for(int i=0;i<path.steps;i++){
        J *v=obj();add(v,"name",string(path.name[i]));add(v,"cost",number(path.cost[i]));push(steps,v);
    }
    return r;
}
static J *validate(J *s){
    int comp[N]={0},queue[N],count=0;
    for(int i=0;i<graph.count;i++)if(!comp[i]){
        int end=1;queue[0]=i;comp[i]=++count;
        for(int j=0;j<end;j++)for(int k=graph.head[queue[j]];k>=0;k=graph.edges[k].next){
            int u=graph.edges[k].to;
            if(!comp[u]){comp[u]=count;queue[end++]=u;}
        }
    }
    J *r=obj(),*off=array(),*far=array(),*overlap=array(),*connections=array();
    add(r,"components",number(count));add(r,"nodes",number(graph.count));add(r,"roads",number(graph.roads));
    add(r,"outside",off);add(r,"missingOrFarEntrance",far);add(r,"possibleOverlaps",overlap);add(r,"access",connections);
    for(int i=1;i<=graph.places;i++){
        J *b=by_index[i],*ent=get(b,"entrance");
        double e=num(b,"east"),n=num(b,"north");
        int k=graph.place[i].node;
        if(!inside(get(s,"boundary"),e,n))push(off,number(idof(b)));
        double d=k<0?INFINITY:hypot(graph.points[k].x-(ent?x(ent):e),graph.points[k].z-(ent?y(ent):n));
        if(!ent||d>30)push(far,number(idof(b)));
        J *a=obj();add(a,"id",number(idof(b)));add(a,"component",number(k<0?0:comp[k]));
        if(k>=0){add(a,"distance",number(d));add(a,"node",pair(graph.points[k].x,graph.points[k].z));}
        push(connections,a);
        for(int j=1;j<i;j++){
            J *other=by_index[j];bool intersects=true;
            double t=num(b,"yaw")*M_PI/180,u=num(other,"yaw")*M_PI/180;
            for(int axis=0;axis<4;axis++){
                double w=(axis<2?t:u)+(axis%2)*M_PI/2;
                double gap=fabs((e-num(other,"east"))*cos(w)-(n-num(other,"north"))*sin(w));
                double span=num(b,"width")*fabs(cos(t-w))+num(b,"depth")*fabs(sin(t-w))+
                    num(other,"width")*fabs(cos(u-w))+num(other,"depth")*fabs(sin(u-w));
                if(gap*2>=span-.001){intersects=false;break;}
            }
            if(intersects)push(overlap,pair(idof(other),idof(b)));
        }
    }
    return r;
}
static J *search_map(J *s,J *q){
    const char *term=str(q,"query");J *r=array(),*v;
    for(int i=1;i<=graph.places;i++){
        J *b=by_index[i];
        bool hit=matches(&graph,i,term);
        if(idof(b)!=i||!get(b,"base"))hit=strstr(str(b,"name"),term)!=NULL;
        if(*term&&strspn(term,"0123456789")==strlen(term))hit=strtol(term,NULL,10)==idof(b);
        if(hit||(*str(b,"alias")&&strstr(str(b,"alias"),term))){
            J *p=obj();fields(p,b," name category id alias ");push(r,p);
        }
    }
    each(v,get(s,"roads")){
        const char *name=str(v,"name");
        if(!strstr(name,term))continue;
        J *found;each(found,r)if(eq(str(found,"name"),name))break;
        if(!found){J *p=obj();add(p,"name",string(name));add(p,"category",string("道路"));push(r,p);}
    }
    return r;
}
J *query_map(J *s,J *q){
    const char *op=str(q,"op");
    if(eq(op,"building_list")||eq(op,"road_list")){
        J *rows=array(),*v;bool road=eq(op,"road_list");
        each(v,get(s,road?"roads":"buildings")){
            J *p=copy(v);cJSON_DeleteItemFromObjectCaseSensitive(p,"footprint");push(rows,p);
        }
        return rows;
    }
    if(eq(op,"building_get")||eq(op,"road_get")){
        J *b=find(get(s,eq(op,"road_get")?"roads":"buildings"),idof(q));return b?copy(b):fail("对象不存在");
    }
    if(eq(op,"coordinate_convert")){
        J *o=get(s,"origin");double a=111320*cos(y(o)*M_PI/180),b=111132-560*cos(2*y(o)*M_PI/180);
        if(point(get(q,"lonlat"))){J *p=get(q,"lonlat");return pair((x(p)-x(o))*a,(y(p)-y(o))*b);}
        if(point(get(q,"local"))){J *p=get(q,"local");return pair(x(o)+x(p)/a,y(o)+y(p)/b);}
        return fail("请提供 local 或 lonlat 坐标");
    }
    if(eq(op,"route_plan")||eq(op,"graph_validate")||eq(op,"scene_validate")||eq(op,"search")){
        if(!build(s))return fail("路网超过容量");
        if(eq(op,"route_plan"))return route(q);
        if(eq(op,"search"))return search_map(s,q);
        return validate(s);
    }
    return NULL;
}
