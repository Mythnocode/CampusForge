#pragma once
#include <stdbool.h>
#include "cJSON.h"
typedef cJSON J;
#define get cJSON_GetObjectItemCaseSensitive
#define obj cJSON_CreateObject
#define array cJSON_CreateArray
#define add cJSON_AddItemToObject
#define push cJSON_AddItemToArray
#define each(a,b) cJSON_ArrayForEach(a,(b))
#define at cJSON_GetArrayItem
#define len cJSON_GetArraySize
#define drop cJSON_Delete
#define copy(x) cJSON_Duplicate(x,1)
#define number cJSON_CreateNumber
#define string(v) cJSON_CreateString(v)
#define eq(a,b) (strcmp((a),(b))==0)
static inline const char *str(J *j,const char *k){const char *v=cJSON_GetStringValue(get(j,k));return v?v:"";}
static inline double num(J *j,const char *k){return cJSON_GetNumberValue(get(j,k));}
static inline int idof(J *j){J *v=get(j,"id");return cJSON_IsNumber(v)?v->valueint:0;}
static inline void put(J *j,const char *k,J *v){cJSON_DeleteItemFromObjectCaseSensitive(j,k);add(j,k,v);}
static inline J *fail(const char *msg){J *r=obj();add(r,"error",string(msg));return r;}
bool database_open(void);
J *dispatch(J *q);
J *query_map(J *s,J *q);
const char *mutate(J *s,J *q);
int save_asset(const void *buf,int size);
void *asset(int id,int *size);
bool start_server(void);
J *call(J *q);
#define PORT 8876
#define URL "http://127.0.0.1:8876/"
