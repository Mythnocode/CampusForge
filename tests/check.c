#include "campus.h"
#include <math.h>
#include <stdio.h>
static Campus c;
int main(int argc,char **argv){
    if(!load(&c,"data/campus.tsv"))return 1;
    for(int i=1;i<=c.places;i++)if(!*c.place[i].description)return 7;
    FILE *ref=argc>1?fopen(argv[1],"r"):NULL;
    if(argc>1&&!ref)return 2;
    Route d,a;
    if(shortest(&c,0,1,false,&a)||!matches(&c,4,"图书")||!matches(&c,21,"2号宿舍"))return 3;
    for(int i=1;i<=c.places;i++)for(int j=1;j<=c.places;j++){
        double expected,sum=0;
        if(!shortest(&c,i,j,false,&d)||!shortest(&c,i,j,true,&a))return 4;
        for(int k=0;k<d.steps;k++)sum+=d.cost[k];
        if(fabs(sum-d.meters)>1e-6||fabs(d.meters-a.meters)>1e-6||
           d.path[0]!=c.place[i].node||d.path[d.length-1]!=c.place[j].node)return 5;
        if(ref&&(fscanf(ref,"%lf",&expected)!=1||fabs(expected-d.meters)>1e-6))return 6;
    }
    if(ref)fclose(ref);
    printf("%d route pairs passed\n",c.places*c.places);
}