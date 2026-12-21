#include <wincrypt.h>
#define AI_FILE "data/ai.dat"
static J *settings(void){
    FILE *f=fopen(AI_FILE,"rb");
    if(!f){
        J *c=obj();
        const char *names[]={"url","model","key"},*vars[]={"XPU_AI_URL","XPU_AI_MODEL","XPU_AI_KEY"};
        for(int i=0;i<3;i++){const char *v=getenv(vars[i]);add(c,names[i],string(v?v:""));}
        return c;
    }
    BYTE buf[32768];DWORD n=fread(buf,1,sizeof buf,f);fclose(f);
    DATA_BLOB src={n,buf},out={0};
    if(!CryptUnprotectData(&src,NULL,NULL,NULL,NULL,CRYPTPROTECT_UI_FORBIDDEN,&out))return obj();
    J *c=cJSON_ParseWithLength((char*)out.pbData,out.cbData);
    SecureZeroMemory(out.pbData,out.cbData);LocalFree(out.pbData);
    return c?c:obj();
}
static J *configure(J *q){
    J *c=settings();
    if(eq(str(q,"op"),"ai_save")){
        const char *url=str(q,"url"),*model=str(q,"model"),*key=str(q,"key");
        if(!*model||strlen(model)>200||strlen(url)>2000||strpbrk(url," \r\n\t?#@")||
           (strncmp(url,"https://",8)&&strncmp(url,"http://127.0.0.1:",17)&&strncmp(url,"http://localhost:",17))||
           strlen(key)>3800||strpbrk(key,"\r\n")){
            drop(c);return fail("请填写完整 HTTPS 接口或本机 HTTP 端口地址、模型和有效密钥");
        }
        if(!*key&&!cJSON_IsTrue(get(q,"clear"))&&eq(url,str(c,"url")))key=str(c,"key");
        J *next=obj();add(next,"url",string(url));add(next,"model",string(model));add(next,"key",string(key));
        drop(c);c=next;
        char *s=cJSON_PrintUnformatted(c);
        DATA_BLOB src={(DWORD)strlen(s)+1,(BYTE*)s},out={0};
        BOOL ok=CryptProtectData(&src,NULL,NULL,NULL,NULL,CRYPTPROTECT_UI_FORBIDDEN,&out);
        SecureZeroMemory(s,src.cbData);free(s);
        if(ok){
            FILE *f=fopen(AI_FILE ".tmp","wb");
            ok=f&&fwrite(out.pbData,1,out.cbData,f)==out.cbData;
            if(f&&fclose(f))ok=FALSE;
            LocalFree(out.pbData);
            if(ok)ok=MoveFileExA(AI_FILE ".tmp",AI_FILE,MOVEFILE_REPLACE_EXISTING|MOVEFILE_WRITE_THROUGH);
        }
        if(!ok){drop(c);return fail("保存失败，请检查 data 目录权限");}
    }
    J *r=obj();add(r,"url",string(str(c,"url")));add(r,"model",string(str(c,"model")));
    add(r,"hasKey",cJSON_CreateBool(*str(c,"key")!=0));drop(c);return r;
}
