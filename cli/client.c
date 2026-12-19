#include <windows.h>
#include <winhttp.h>
#include <string.h>
#include "api.h"

J *call(J *q){
    static HINTERNET session,conn;
    if(!session){
        session=WinHttpOpen(L"CampusForge/3",WINHTTP_ACCESS_TYPE_NO_PROXY,NULL,NULL,0);
        WinHttpSetTimeouts(session,2000,2000,5000,10000);
        conn=WinHttpConnect(session,L"127.0.0.1",PORT,0);
    }
    HINTERNET req=WinHttpOpenRequest(conn,L"POST",L"/rpc",NULL,NULL,NULL,0);
    char *body=cJSON_PrintUnformatted(q);drop(q);
    DWORD n=strlen(body);
    J *out=NULL;char *buffer=NULL;
    if(req&&WinHttpSendRequest(req,L"X-XPU: studio\r\nContent-Type: application/json\r\n",-1,body,n,n,0)&&WinHttpReceiveResponse(req,NULL)){
        DWORD size=0,len=sizeof size;
        if(WinHttpQueryHeaders(req,WINHTTP_QUERY_CONTENT_LENGTH|WINHTTP_QUERY_FLAG_NUMBER,NULL,&size,&len,NULL)&&size<20000000){
            buffer=calloc(size+1,1);
            DWORD got=0,k;
            while(buffer&&got<size&&WinHttpReadData(req,buffer+got,size-got,&k)&&k)got+=k;
            if(buffer&&got==size)out=cJSON_Parse(buffer);
        }
    }
    if(req)WinHttpCloseHandle(req);
    free(body);free(buffer);
    return out?out:fail("C 服务连接失败，请检查本机 8876 端口");
}
