#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <string.h>
#include "api.h"
#include "campus.h"
static Campus original;
int main(void){
    FILE *f=fopen("data/lintong.json","rb");
    if(!f||!load(&original,"data/campus.tsv"))return 1;
    fseek(f,0,SEEK_END);long n=ftell(f);rewind(f);
    char *buf=calloc(n+1,1);
    if(!buf||fread(buf,1,n,f)!=(size_t)n)return 2;
    fclose(f);
    J *s=cJSON_Parse(buf);free(buf);if(!s)return 3;
    J *q=cJSON_Parse("{\"op\":\"route_plan\"}");
    for(int a=1;a<=original.places;a++)for(int b=1;b<=original.places;b++){
        Route path;
        if(!shortest(&original,a,b,false,&path))return 4;
        put(q,"from",number(a));put(q,"to",number(b));
        for(int k=0;k<2;k++){
            put(q,"algo",string(k?"astar":"dijkstra"));
            J *result=query_map(s,q);
            if(!isfinite(num(result,"meters"))||fabs(path.meters-num(result,"meters"))>1e-6){
                fprintf(stderr,"%d -> %d expected %f got %f\n",a,b,path.meters,num(result,"meters"));return 5;
            }
            drop(result);
        }
    }
    drop(q);drop(s);puts("Both algorithms agree with all 1936 original routes");
    return 0;
}