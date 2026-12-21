#include <winsock2.h>
#include <windows.h>
#include <process.h>
#include <stdio.h>
#include <string.h>
#include <ctype.h>
#include "api.h"
#include "buildings.h"

#include "assistant.inc"
#include "generator.inc"
static SOCKET listener;
static CRITICAL_SECTION lock;
static volatile LONG epoch;
static bool sendall(SOCKET s,const char *p,int n){
    while(n>0){int k=send(s,p,n,0);if(k<=0)return false;p+=k;n-=k;}
    return true;
}
static void reply(SOCKET s,int status,const char *mime,const char *data,int size){
    char h[450];
    int n=snprintf(h,sizeof h,"HTTP/1.1 %d %s\r\nContent-Type: %s\r\nContent-Length: %d\r\nX-Content-Type-Options: nosniff\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",status,status==200?"OK":"Error",mime,size);
    sendall(s,h,n);sendall(s,data,size);
}
static void events(SOCKET s){
    const char *header="HTTP/1.1 200 OK\r\nContent-Type: text/event-stream\r\nCache-Control: no-cache\r\nConnection: close\r\n\r\n";
    if(!sendall(s,header,strlen(header)))return;
    LONG last=-1;
    for(int i=0;;i++){
        LONG current=InterlockedCompareExchange(&epoch,0,0);
        if(last!=current||i%60==0){
            char buf[80];int n=snprintf(buf,sizeof buf,"data: %ld\n\n",current);
            if(!sendall(s,buf,n))break;
            last=current;
        }
        Sleep(250);
    }
}
static void handle(SOCKET s){
    char req[16384],path[2048],method[8],*end;int n=0;
    do{
        int k=recv(s,req+n,sizeof(req)-n-1,0);if(k<=0)return;
        n+=k;req[n]=0;end=strstr(req,"\r\n\r\n");
    }while(!end);
    char *payload=end+4;
    if(sscanf(req,"%7s %2047s",method,path)!=2)goto bad;
    for(char *c=strstr(req,"\r\n");c<payload;c++)*c=(char)tolower((unsigned char)*c);
    if(!strstr(req,"\r\nhost: 127.0.0.1:8876\r\n")&&!strstr(req,"\r\nhost: localhost:8876\r\n"))goto bad;
    path[strcspn(path,"?")]=0;
    if(eq(method,"POST")){
        char *length=strstr(req,"\r\ncontent-length: ");
        if(!length||!strstr(req,"\r\nx-xpu: studio\r\n"))goto bad;
        long size=strtol(length+18,NULL,10);
        int got=n-(int)(payload-req);
        if(size<1||size>MAX_MODEL||got>size)goto bad;
        char *body=malloc(size+1);if(!body)goto bad;
        memcpy(body,payload,got);body[size]=0;
        while(got<size){int k=recv(s,body+got,size-got,0);if(k<=0){free(body);return;}got+=k;}
        J *result=NULL;
        EnterCriticalSection(&lock);
        if(eq(path,"/rpc")){
            J *q=cJSON_ParseWithOpts(body,NULL,1);
            if(q){
                if(eq(str(q,"op"),"ai_config")||eq(str(q,"op"),"ai_save"))result=configure(q);
                else if(eq(str(q,"op"),"ai_test")||eq(str(q,"op"),"ai_vision")){
                    J *cfg=settings();LeaveCriticalSection(&lock);
                    result=eq(str(q,"op"),"ai_test")?probe(cfg):vision(cfg,q);drop(cfg);EnterCriticalSection(&lock);
                }else if(eq(str(q,"op"),"campus_generate")){
                    LeaveCriticalSection(&lock);
                    result=generate_campus(q);
                    EnterCriticalSection(&lock);
                }else if(eq(str(q,"op"),"ai_plan")){
                    J *read=obj();add(read,"op",string("campus_info"));add(read,"campus",string(str(q,"campus")));
                    add(read,"draft",string(str(q,"draft")));
                    J *snapshot=dispatch(read);drop(read);
                    if(get(snapshot,"error"))result=snapshot;
                    else{
                        J *cfg=settings();LeaveCriticalSection(&lock);
                        J *trial=copy(snapshot);
                        result=plan_map(q,trial,cfg);drop(cfg);drop(trial);
                        EnterCriticalSection(&lock);
                        J *check=copy(q);put(check,"op",string("campus_info"));
                        J *live=dispatch(check);drop(check);
                        if(!get(result,"error")&&(num(live,"revision")!=num(snapshot,"revision")||
                            !cJSON_Compare(get(live,"state"),get(snapshot,"state"),1))){
                            drop(result);result=fail("地图已变化，请重新生成建议");
                        }
                        drop(live);drop(snapshot);
                    }
                }else result=dispatch(q);
                if(!eq(str(q,"op"),"campus_generate")&&!get(result,"unchanged")&&!eq(str(q,"op"),"ai_plan")&&!get(result,"error")&&(get(result,"revision")||eq(str(q,"op"),"campus_create"))&&
                   !eq(str(q,"op"),"version")&&!eq(str(q,"op"),"campus_info")&&!eq(str(q,"op"),"edit_preview")&&!eq(str(q,"op"),"edit_diff")&&!eq(str(q,"op"),"campus_export"))
                    InterlockedIncrement(&epoch);
                drop(q);
            }
        }else if(eq(path,"/asset")&&size>=12&&(!memcmp(body,"glTF",4)||(!memchr(body,0,size)&&strstr(body,"v ")&&strstr(body,"f ")))){
            int id=save_asset(body,size);if(id){result=obj();add(result,"asset",number(id));}
        }
        LeaveCriticalSection(&lock);free(body);
        if(!result)goto bad;
        char *response=cJSON_PrintUnformatted(result);
        reply(s,get(result,"error")?400:200,"application/json; charset=utf-8",response,strlen(response));
        free(response);drop(result);return;
    }
    if(!eq(method,"GET"))goto bad;
    if(eq(path,"/events")){events(s);return;}
    if(eq(path,"/health")){reply(s,200,"text/plain","CampusForge/3",13);return;}
    int id;char extra;
    if(sscanf(path,"/asset/%9d%c",&id,&extra)==1){
        int size;EnterCriticalSection(&lock);void *p=asset(id,&size);LeaveCriticalSection(&lock);
        if(p){reply(s,200,"application/octet-stream",p,size);free(p);return;}
        goto bad;
    }
    const char *file=NULL,*type=NULL;
    if(eq(path,"/")||eq(path,"/index.html")){file="web/dist/index.html";type="text/html; charset=utf-8";}
    if(eq(path,"/app.js")){file="web/dist/app.js";type="text/javascript; charset=utf-8";}
    if(eq(path,"/app.css")){file="web/dist/app.css";type="text/css; charset=utf-8";}
    if(eq(path,"/api/preview")){file="data/preview.bin";type="application/octet-stream";}
    FILE *f=file?fopen(file,"rb"):NULL;
    if(!f){reply(s,404,"text/plain","Not found",9);return;}
    fseek(f,0,SEEK_END);long sz=ftell(f);rewind(f);
    char *p=sz>0&&sz<16000000?malloc(sz):NULL;
    if(p&&fread(p,1,sz,f)==(size_t)sz)reply(s,200,type,p,sz);
    free(p);fclose(f);if(eq(path,"/api/preview"))DeleteFileA(file);return;
bad:
    reply(s,400,"application/json","{\"error\":\"bad request\"}",23);
}
static volatile LONG clients;
static unsigned __stdcall worker(void *arg){
    SOCKET s=(SOCKET)arg;DWORD timeout=10000;
    setsockopt(s,SOL_SOCKET,SO_RCVTIMEO,(char*)&timeout,sizeof timeout);
    setsockopt(s,SOL_SOCKET,SO_SNDTIMEO,(char*)&timeout,sizeof timeout);
    handle(s);closesocket(s);InterlockedDecrement(&clients);return 0;
}
static unsigned __stdcall listen_loop(void *unused){
    (void)unused;
    for(;;){
        SOCKET s=accept(listener,NULL,NULL);if(s==INVALID_SOCKET)break;
        LONG count=InterlockedIncrement(&clients);
        HANDLE h=count<=32?(HANDLE)_beginthreadex(NULL,4*1024*1024,worker,(void*)s,0,NULL):NULL;
        if(h)CloseHandle(h);else{closesocket(s);InterlockedDecrement(&clients);}
    }
    return 0;
}
bool start_server(void){
    WSADATA data;
    if(WSAStartup(MAKEWORD(2,2),&data))return false;
    struct sockaddr_in addr={0};
    addr.sin_family=AF_INET;addr.sin_port=htons(PORT);addr.sin_addr.s_addr=htonl(INADDR_LOOPBACK);
    listener=socket(AF_INET,SOCK_STREAM,0);
    if(bind(listener,(struct sockaddr*)&addr,sizeof addr)){
        int used=WSAGetLastError()==WSAEADDRINUSE;
        closesocket(listener);WSACleanup();return used;
    }
    if(!database_open()||listen(listener,16))return false;
    InitializeCriticalSection(&lock);
    HANDLE h=(HANDLE)_beginthreadex(NULL,0,listen_loop,NULL,0,NULL);
    if(!h)return false;
    CloseHandle(h);return true;
}
