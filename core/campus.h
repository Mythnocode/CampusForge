#pragma once
#include <stdbool.h>
enum { N=3072, E=1536, P=320 };
typedef struct {double x,z;} Point;
typedef struct {int node; char name[96],category[48]; const char *description;} Place;
typedef struct {int to,next; double cost; char name[96];} Edge;
typedef struct {
    int count,roads,places,total,head[N];
    Point points[N];
    Edge edges[E*2];
    Place place[P+1]; // 1-based campus numbers, followed by searchable roads
    double lower_bound;
} Campus;
typedef struct {
    int path[N],length,visited,steps;
    const char *name[N];
    double cost[N],meters;
} Route;
bool load(Campus *c,const char *path);
bool matches(const Campus *c,int id,const char *query);
bool shortest(const Campus *c,int from,int to,bool astar,Route *result);
