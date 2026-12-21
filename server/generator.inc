// Whitelist name and two booleans. No shell, caller paths or replace flag.
static volatile LONG generating;
static J *generate_campus(J *input){
    const char *name=str(input,"name");
    if(!*name||strlen(name)>90||strpbrk(name,"<>\"\\&\r\n"))return fail("请填写合法的学校和校区名称");
    if(InterlockedCompareExchange(&generating,1,0))return fail("已有校区正在生成");
    wchar_t temp[MAX_PATH],file[MAX_PATH]={0},module[2048],cmd[4096];
    J *out=NULL,*request=obj();add(request,"name",string(name));
    add(request,"photos",cJSON_CreateBool(cJSON_IsTrue(get(input,"photos"))));
    add(request,"visual",cJSON_CreateBool(!cJSON_IsFalse(get(input,"visual"))));
    DWORD n=GetTempPathW(MAX_PATH,temp);
    if(!n||n>=MAX_PATH||!GetTempFileNameW(temp,L"xpu",0,file))goto done;
    FILE *f=_wfopen(file,L"wb");
    if(!f)goto done;
    char *body=cJSON_PrintUnformatted(request);
    fputs(body,f);free(body);fclose(f);
    n=GetModuleFileNameW(NULL,module,2048);
    if(!n||n>=2048)goto done;
    for(int i=0;i<2;i++){
        wchar_t *slash=wcsrchr(module,L'\\');
        if(!slash)goto done;
        *slash=0;
    }
    swprintf(cmd,4096,L"node.exe \"%ls\\mcp\\generator-cli.mjs\" --bridge \"%ls\"",module,file);
    PROCESS_INFORMATION pi={0};STARTUPINFOW si={0};si.cb=sizeof si;
    if(!CreateProcessW(NULL,cmd,NULL,NULL,FALSE,CREATE_NO_WINDOW,NULL,NULL,&si,&pi))goto done;
    if(WaitForSingleObject(pi.hProcess,100000)==WAIT_TIMEOUT){
        TerminateProcess(pi.hProcess,1);WaitForSingleObject(pi.hProcess,2000);
        out=fail("生成超时，请刷新校区列表检查写入状态");
    }
    CloseHandle(pi.hThread);CloseHandle(pi.hProcess);
    if(!out&&(f=_wfopen(file,L"rb"))){
        char *buf=calloc(262145,1);
        if(buf){fread(buf,1,262144,f);out=cJSON_Parse(buf);free(buf);}
        fclose(f);
        if(!get(out,"campus")&&!get(out,"error")){drop(out);out=NULL;}
    }
done:
    if(*file)DeleteFileW(file);
    drop(request);InterlockedExchange(&generating,0);
    return out?out:fail("无法启动一键建图，请检查 Node.js 及 mcp 目录");
}