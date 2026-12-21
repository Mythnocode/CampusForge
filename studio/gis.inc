// WGS84 GeoJSON -> campus metres. All geometry is staged in a transaction-owned
// snapshot, so validation failures leave the live graph and its revision intact.
typedef struct {double lon,lat,dx,dy;} Projection;
static J *local_point(Projection p,J *ll){
    if(!cJSON_IsArray(ll)||!cJSON_IsNumber(at(ll,0))||!cJSON_IsNumber(at(ll,1))||fabs(x(ll))>180||fabs(y(ll))>90)return NULL;
    J *v=pair(round((x(ll)-p.lon)*p.dx*1000)/1000,round((y(ll)-p.lat)*p.dy*1000)/1000);
    if(!point(v)){drop(v);return NULL;}
    return v;
}
static J *local_ring(Projection p,J *coords){
    if(!cJSON_IsArray(coords)||len(coords)>1025)return NULL;
    J *out=array(),*v;
    each(v,coords){
        J *a=local_point(p,v);
        if(!a){drop(out);return NULL;}
        if(out->child&&distance(out->child->prev,a)<.001){drop(a);continue;}
        push(out,a);
    }
    if(len(out)>1&&distance(out->child,out->child->prev)<.001)drop(cJSON_DetachItemViaPointer(out,out->child->prev));
    if(!polygon(out)){drop(out);return NULL;}
    return out;
}
static double prop_num(J *props,const char *key,double fallback){
    J *v=get(props,key);
    if(!v)return fallback;
    double n=cJSON_IsString(v)?strtod(v->valuestring,NULL):num(props,key);
    return isfinite(n)&&n>0?n:fallback;
}
static const char *import_shape(J *s,Projection p,J *props,J *coords,bool multi){
    J *rings=array(),*poly,*v;
    double west=INFINITY,east=-INFINITY,south=INFINITY,north=-INFINITY;
    each(poly,coords){
        J *a=local_ring(p,multi?at(poly,0):poly);
        if(!a){drop(rings);return "建筑轮廓无效，请检查原点、坐标和多边形";}
        each(v,a){
            west=fmin(west,x(v));east=fmax(east,x(v));
            south=fmin(south,y(v));north=fmax(north,y(v));
        }
        push(rings,a);
        if(!multi)break;
    }
    if(!len(rings)){drop(rings);return "空多边形";}
    double e=(west+east)/2,n=(south+north)/2;
    each(poly,rings)each(v,poly){
        cJSON_SetNumberValue(at(v,0),x(v)-e);
        cJSON_SetNumberValue(at(v,1),y(v)-n);
    }
    J *q=obj();add(q,"footprint",rings);
    const char *name=str(props,"name");char label[96];
    if(!*name)name="未命名建筑";
    if(!safe(name)||strlen(name)>75){drop(q);return "建筑名过长或含不支持的字符";}
    snprintf(label,sizeof label,"%s",name);
    for(int i=2;;i++){
        J *b;each(b,get(s,"buildings"))if(eq(str(b,"name"),label))break;
        if(!b)break;
        snprintf(label,sizeof label,"%s %d",name,i);
    }
    add(q,"name",string(label));add(q,"east",number(e));add(q,"north",number(n));
    add(q,"width",number(east-west));add(q,"depth",number(north-south));
    add(q,"height",number(prop_num(props,"height",prop_num(props,"building:levels",4)*3.5)));
    fields(q,props," category color facade ");
    if(get(props,"entrance")){
        J *entry=local_point(p,get(props,"entrance"));
        if(!entry){drop(q);return "入口坐标无效";}
        add(q,"entrance",entry);
    }
    const char *err=building_change(s,q,"building_create");
    if(!err)fields(get(s,"buildings")->child->prev,props," osm estimated ");
    drop(q);return err;
}
static const char *import_line(J *s,Projection p,J *props,J *coords){
    J *prev=NULL,*pt;
    if(!cJSON_IsArray(coords)||len(coords)<2)return "道路折线缺少顶点";
    each(pt,coords){
        J *a=local_point(p,pt);
        if(!a){drop(prev);return "道路坐标无效或超出原点范围";}
        if(prev&&distance(prev,a)>.01){
            J *q=obj();add(q,"a",copy(prev));add(q,"b",copy(a));
            add(q,"width",number(prop_num(props,"width",4)));
            if(*str(props,"name"))add(q,"name",string(str(props,"name")));
            const char *err=road_change(s,q,"road_create");drop(q);
            if(err){drop(a);drop(prev);return err;}
        }
        drop(prev);prev=a;
    }
    drop(prev);return NULL;
}
static int compare_cut(const void *a,const void *b){
    double u=*(const double*)a,v=*(const double*)b;return (u>v)-(u<v);
}
static double cross(double a,double b,double c,double d){return a*d-b*c;}
static double projection(J *p,J *a,J *b){
    double u=x(b)-x(a),v=y(b)-y(a);
    return fmax(0,fmin(1,((x(p)-x(a))*u+(y(p)-y(a))*v)/(u*u+v*v)));
}
static J *along(J *a,J *b,double t){return pair(x(a)+(x(b)-x(a))*t,y(a)+(y(b)-y(a))*t);}
// Planar pedestrian paths. Preserve road ids for the first part and apportion
// surveyed weights by fraction. Do not join grade-separated ways here.
static const char *node_roads(J *s,bool entrances){
    J *roads=get(s,"roads"),*r,*other,*b;
    if(!len(roads))return NULL;
    if(entrances){
        each(b,get(s,"buildings")){
            J *entry=get(b,"entrance"),*p=entry?copy(entry):pair(num(b,"east"),num(b,"north"));
            double best=INFINITY;J *nearest=NULL;
            each(r,roads){
                J *a=get(r,"a"),*z=get(r,"b"),*v=along(a,z,projection(p,a,z));
                double d=distance(p,v);
                if(d<best){drop(nearest);nearest=v;best=d;}else drop(v);
            }
            drop(p);
            if(!entry){put(b,"entrance",copy(nearest));put(b,"inferred",cJSON_CreateTrue());}
            put(b,"accessPoint",nearest);
        }
    }
    J *result=array();
    each(r,roads){
        J *a=get(r,"a"),*z=get(r,"b");
        double dx=x(z)-x(a),dy=y(z)-y(a),length=hypot(dx,dy);
        double cuts[E*2+P+1];int count=0;
        each(other,roads)if(other!=r){
            J *c=get(other,"a"),*d=get(other,"b");
            double ux=x(d)-x(c),uy=y(d)-y(c),den=cross(dx,dy,ux,uy);
            double u=x(c)-x(a),v=y(c)-y(a);
            if(fabs(den)<1e-9){
                if(fabs(cross(u,v,dx,dy))<.00001){cuts[count++]=projection(c,a,z);cuts[count++]=projection(d,a,z);}
                continue;
            }
            double t=cross(u,v,ux,uy)/den,w=cross(u,v,dx,dy)/den;
            if(t>0&&t<1&&w>=-1e-7&&w<=1.0000001)cuts[count++]=t;
        }
        if(entrances)each(b,get(s,"buildings")){
            J *pt=get(b,"accessPoint");double t=projection(pt,a,z);
            J *m=along(a,z,t);if(distance(pt,m)<.0001)cuts[count++]=t;drop(m);
        }
        cuts[count++]=1;
        qsort(cuts,count,sizeof(double),compare_cut);
        double start=0;
        for(int i=0;i<count;i++){
            double end=cuts[i];
            if(end<1&&(1-end)*length<.001)continue;
            if((end-start)*length<.0001)continue;
            if(len(result)>=E){drop(result);return "自动拆分后超过路段容量";}
            J *part=copy(r);
            if(start>0)put(part,"id",number(next(s,"nextRoad")));
            put(part,"a",along(a,z,start));put(part,"b",along(a,z,end));
            put(part,"meters",number(num(r,"meters")*(end-start)));push(result,part);
            start=end;
        }
    }
    each(b,get(s,"buildings"))cJSON_DeleteItemFromObjectCaseSensitive(b,"accessPoint");
    put(s,"roads",result);put(s,"editedRoads",cJSON_CreateTrue());
    return NULL;
}
static const char *import_geojson(J *s,J *data){
    J *features=get(data,"features"),*f,*o=get(s,"origin");
    if(!eq(str(data,"type"),"FeatureCollection")||!cJSON_IsArray(features)||!len(features)||len(features)>5000)return "需要 WGS84 GeoJSON FeatureCollection";
    if(len(get(s,"buildings"))||len(get(s,"roads"))||len(get(s,"decor")))return "请导入空白校区，已有地图不会被替换";
    if(get(data,"origin")){
        J *q=obj();add(q,"origin",copy(get(data,"origin")));
        const char *err=campus_change(s,q);drop(q);if(err)return err;
        o=get(s,"origin");
    }
    Projection p={x(o),y(o),111320*cos(y(o)*M_PI/180),111132-560*cos(2*y(o)*M_PI/180)};
    int ignored=0;
    each(f,features){
        J *pr=get(f,"properties"),*geo=get(f,"geometry"),*coords=get(geo,"coordinates"),*v;
        const char *kind=str(pr,"kind"),*typ=str(geo,"type"),*err=NULL;
        if(eq(kind,"boundary")||eq(str(pr,"amenity"),"university")){
            J *ring=local_ring(p,at(coords,0));if(!ring)return "校界无效";
            put(s,"boundary",ring);
        }else if(eq(typ,"LineString")||eq(typ,"MultiLineString")){
            if(get(pr,"bridge")||get(pr,"tunnel")||eq(str(pr,"access"),"private")){ignored++;continue;}
            if(eq(typ,"LineString"))err=import_line(s,p,pr,coords);
            else each(v,coords){err=import_line(s,p,pr,v);if(err)break;}
        }else if(eq(typ,"Point")&&(eq(kind,"tree")||eq(kind,"grass")||eq(kind,"water")||eq(str(pr,"natural"),"tree"))){
            J *pt=local_point(p,coords);if(!pt)return "景观坐标无效";
            J *q=obj();add(q,"op",string("decor_create"));add(q,"kind",string(*kind?kind:"tree"));
            add(q,"east",number(x(pt)));add(q,"north",number(y(pt)));fields(q,pr," size ");
            err=mutate(s,q);drop(q);drop(pt);
        }else if(eq(typ,"Polygon")||eq(typ,"MultiPolygon")){
            if(!get(pr,"building")&&(get(pr,"landuse")||get(pr,"natural")||get(pr,"highway"))){ignored++;continue;}
            err=import_shape(s,p,pr,coords,eq(typ,"MultiPolygon"));
        }else ignored++;
        if(err)return err;
    }
    if(ignored==len(features))return "没有支持的地图要素";
    put(s,"skippedFeatures",number(ignored));fields(s,data," attribution license sources note ");
    return node_roads(s,true);
}
