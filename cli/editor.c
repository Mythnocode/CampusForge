#include <windows.h>
#include <stdio.h>
#include <string.h>
#include "buildings.h"

#ifdef STUDIO
void catalog(Campus *);
#endif
static const char *commands[]={"/route","/search","/add","/buildings","/rename","/map","/web","/manage","/tour","/help","/campus","/new","/edit","/begin","/preview","/diff","/commit","/cancel","/undo","/redo","/history","/restore","/move","/road","/check","/rpc","/attach","/import","/node","/generate","/ai","/api","/api status","/api test","/exit"};
static const char *hints[]={"起点 终点 [astar]","地点或道路","[模型路径]  预览并放置","自建建筑列表","编号 新名称","字符地图","打开三维地图","地点别名","校园导览","命令说明","校区 ID","ID 名称 经度 纬度","地图编辑器","创建草稿","预览","修改清单","提交","放弃草稿","撤销","重做","历史","版本号","ID 东移 北移","名称 e1 n1 e2 n2","路网检查","JSON 操作","草稿码","GeoJSON 路径（空校区）","按交点拆分道路","学校校区名 → 自动生成","指令 → 新草稿","配置模型","查看模型","测试连接","退出"};
static wchar_t history[20][256];
static int saved;
static int candidates(Campus *c,const char *line,const char **options,const char **tips){
    int n=0;
    const char *last=strrchr(line,' ');
    if(!last){
        for(int i=0;i<(int)(sizeof commands/sizeof *commands);i++)
            if(!strncmp(commands[i],line,strlen(line))){
                tips[n]=hints[i];options[n++]=commands[i];
            }
    }else{
        int spaces=0;
        for(const char *p=line;*p;p++)spaces+=*p==' ';
        if(!strncmp(line,"/route ",7)&&spaces==3){
            if(!strncmp("astar",last+1,strlen(last+1)))options[n++]="astar";
        }else if((!strncmp(line,"/route ",7)&&spaces<=2)||
            (spaces==1&&(!strncmp(line,"/search ",8)||!strncmp(line,"/manage ",8)||!strncmp(line,"/rename ",8)))){
            int limit=!strncmp(line,"/search ",8)?c->total:c->places;
            int first=1;
            for(int i=first;i<=limit;i++)if(matches(c,i,last+1)){
                tips[n]=c->place[i].category;
                options[n++]=c->place[i].name;
            }
        }
    }
    return n;
}
bool edit_line(Campus *c,char *buf,int size){
    HANDLE in=GetStdHandle(STD_INPUT_HANDLE),out=GetStdHandle(STD_OUTPUT_HANDLE);
    DWORD mode,om;
    if(!GetConsoleMode(in,&mode)||!GetConsoleMode(out,&om))return fgets(buf,size,stdin)!=NULL;
    SetConsoleMode(in,mode&~(ENABLE_LINE_INPUT|ENABLE_ECHO_INPUT|0x0200));
    wchar_t line[256]={0};
    int len=0,selected=-1,hist=saved;
    bool ok=false,dirty=true;
    const char *options[P+1],*tips[P+1];
    int count=0;
    printf("\n\n\n\n\n");
    for(;;){
        if(dirty){
            WideCharToMultiByte(CP_UTF8,0,line,-1,buf,size,NULL,NULL);
            memset(tips,0,sizeof tips);
            count=candidates(c,buf,options,tips);
            if(selected>=count)selected=-1;
            int first=selected>3?selected-3:0;
            printf("\r\033[5A");
            for(int i=first;i<first+4;i++){
                printf("\033[2K");
                if(i<count)printf("%s  %s %-14s  %s\033[0m",selected==i?"\033[38;5;79m":"\033[90m",
                    selected==i?"›":" ",options[i],tips[i]?tips[i]:"");
                printf("\n");
            }
            printf("\033[2K  \033[90m↑↓ 选择   Tab 补全   Enter 确认   Esc 取消\033[0m\n");
            CONSOLE_SCREEN_BUFFER_INFO info;
            GetConsoleScreenBufferInfo(out,&info);
            int width=info.srWindow.Right-info.srWindow.Left+1;
            int start=0,used=5;
            for(int j=len-1;j>=0;j--){
                used+=line[j]<128?1:2;
                if(used>=width){start=j+1;break;}
            }
            char shown[1024];
            WideCharToMultiByte(CP_UTF8,0,line+start,-1,shown,sizeof shown,NULL,NULL);
            printf("\033[2K  \033[38;5;79m❯\033[0m %s",shown);fflush(stdout);
            dirty=false;
        }
        if(WaitForSingleObject(in,800)==WAIT_TIMEOUT){
            Place old[P+1];
            memcpy(old,c->place,sizeof old);
#ifdef STUDIO
            catalog(c);
#else
            refresh(c,NULL);
#endif
            dirty=memcmp(old,c->place,sizeof old)!=0;continue;
        }
        INPUT_RECORD ev;DWORD got;
        if(!ReadConsoleInputW(in,&ev,1,&got)||!got)break;
        if(ev.EventType!=KEY_EVENT||!ev.Event.KeyEvent.bKeyDown)continue;
        KEY_EVENT_RECORD k=ev.Event.KeyEvent;
        WORD key=k.wVirtualKeyCode;
        dirty=true;
        if(key==VK_UP||key==VK_DOWN){
            int dir=key==VK_UP?-1:1;
            if(count&&!(k.dwControlKeyState&SHIFT_PRESSED)){
                for(int repeat=0;repeat<k.wRepeatCount;repeat++)
                    selected=selected<0?(dir>0?0:count-1):(selected+dir+count)%count;
            }else{
                hist+=dir;if(hist<0)hist=0;if(hist>saved)hist=saved;
                wcscpy(line,hist==saved?L"":history[hist]);len=(int)wcslen(line);selected=-1;
            }
            continue;
        }
        if((key==VK_TAB||(key==VK_RETURN&&selected>=0))&&count){
            const char *choice=options[selected<0?0:selected];
            wchar_t *p=wcsrchr(line,L' ');
            p=p?p+1:line;
            int room=256-(int)(p-line);
            if(MultiByteToWideChar(CP_UTF8,0,choice,-1,NULL,0)<room){
                MultiByteToWideChar(CP_UTF8,0,choice,-1,p,room);
                bool more=!wcschr(line,L' ')&&(!strcmp(choice,"/route")||!strcmp(choice,"/search")||
                    !strcmp(choice,"/rename")||!strcmp(choice,"/manage"));
                if(!wcsncmp(line,L"/route ",7)&&wcschr(line,L' ')==wcsrchr(line,L' '))more=true;
                if(!wcsncmp(line,L"/rename ",8)&&wcschr(line,L' ')==wcsrchr(line,L' '))more=true;
                if(more)wcscat(line,L" ");
                len=(int)wcslen(line);
                selected=-1;
                if(key==VK_TAB||more)continue;
            }
        }
        if(key==VK_RETURN){
            if(!len)continue;
            WideCharToMultiByte(CP_UTF8,0,line,-1,buf,size,NULL,NULL);
            if(saved==20){memmove(history,history+1,19*sizeof history[0]);saved--;}
            wcscpy(history[saved++],line);ok=true;break;
        }
        if(key==VK_ESCAPE)len=0;
        else if(key==VK_BACK){len=len>k.wRepeatCount?len-k.wRepeatCount:0;}
        else if(k.uChar.UnicodeChar>=32&&len<255){
            for(int i=0;i<k.wRepeatCount&&len<255;i++)line[len++]=k.uChar.UnicodeChar;
        }
        else continue;
        line[len]=0;selected=-1;
    }
    SetConsoleMode(in,mode);
    printf("\r\033[5A\033[J  \033[38;5;79m❯\033[0m %s\n",ok?buf:"");
    return ok;
}
