#include <windows.h>
#include <stdio.h>
#include <math.h>
#include <string.h>
#include "buildings.h"

void aliases_read(char names[][64],int count){
    memset(names,0,(P+1)*64);
    FILE *f=fopen("data/aliases.txt","r");
    if(!f)return;
    int id;char alias[64];
    while(fscanf(f,"%d%63s",&id,alias)==2)
        if(id>=1&&id<=count)strcpy(names[id],alias);
    fclose(f);
}
void model_path(char *path,int id){sprintf(path,"data/model-%d.bin",id);}
static bool valid_name(const char *s){
    if(!*s||strlen(s)>=96||strpbrk(s,"\"\\<>&/")||strspn(s,"0123456789")==strlen(s))return false;
    for(const unsigned char *p=(const unsigned char *)s;*p;p++)if(*p<=32||*p==127)return false;
    return MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,s,-1,NULL,0)>0;
}
static bool valid(const Building *b){
    return valid_name(b->name)&&(!strcmp(b->format,"glb")||!strcmp(b->format,"obj"))&&
        b->width>=1&&b->width<=150&&b->yaw>=-180&&b->yaw<=180&&
        b->x>=100&&b->x<=910&&b->z>=240&&b->z<=1310;
}
// Read-only import of files from the previous version.
static bool read_record(int id,Building *b){
    char path[80];
    sprintf(path,"data/model-%d.tsv",id);
    FILE *f=fopen(path,"r");
    if(!f)return false;
    int n=fscanf(f,"%95s%3s%lf%lf%lf%lf",b->name,b->format,&b->x,&b->z,&b->width,&b->yaw);
    fclose(f);
    return n==6&&valid(b);
}
bool refresh(Campus *c,Building *models){
    if(c->places<BASE)return false;
    for(int id=BASE+1;id<=c->places||c->total<P;id++){
        Building b;
        if(!read_record(id,&b))return id>c->places;
        if(id>c->places){
            memmove(c->place+id+1,c->place+id,(c->total-c->places)*sizeof(Place));
            c->places++;c->total++;
        }
        if(models)models[id]=b;
        Place *p=c->place+id;
        strcpy(p->name,b.name);strcpy(p->category,"自建建筑");
        double best=INFINITY;
        for(int i=0;i<c->count;i++){
            double d=hypot(c->points[i].x-b.x,c->points[i].z-b.z);
            if(d<best){best=d;p->node=i;}
        }
    }
    return true;
}
bool stage_model(const char *path){
    wchar_t src[1024];
    if(!MultiByteToWideChar(CP_UTF8,MB_ERR_INVALID_CHARS,path,-1,src,1024))return false;
    const char *ext=strrchr(path,'.');
    if(!ext||(stricmp(ext,".obj")&&stricmp(ext,".glb")))return false;
    WIN32_FILE_ATTRIBUTE_DATA info;
    if(!GetFileAttributesExW(src,GetFileExInfoStandard,&info)||info.nFileSizeHigh||info.nFileSizeLow>MAX_MODEL)return false;
    return CopyFileW(src,L"data/preview.tmp",FALSE)&&MoveFileExW(L"data/preview.tmp",L"data/preview.bin",MOVEFILE_REPLACE_EXISTING);
}
