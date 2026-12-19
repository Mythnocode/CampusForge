#include <windows.h>
#include <stdio.h>
#include <string.h>
#include "buildings.h"
bool edit_line(Campus *,char *,int);
static Campus c;
static int test(const wchar_t *keys,const char *expected){
    HANDLE in=GetStdHandle(STD_INPUT_HANDLE);
    DWORD written;
    for(int i=0;keys[i];i++){
        INPUT_RECORD event={0};
        event.EventType=KEY_EVENT;
        KEY_EVENT_RECORD *k=&event.Event.KeyEvent;
        k->bKeyDown=TRUE;k->wRepeatCount=1;
        if(keys[i]==L'↓')k->wVirtualKeyCode=VK_DOWN;
        else if(keys[i]==L'↑')k->wVirtualKeyCode=VK_UP;
        else if(keys[i]==L'\t')k->wVirtualKeyCode=VK_TAB;
        else if(keys[i]==L'\r'){k->wVirtualKeyCode=VK_RETURN;k->uChar.UnicodeChar=L'\r';}
        else k->uChar.UnicodeChar=keys[i];
        k->wVirtualScanCode=MapVirtualKeyW(k->wVirtualKeyCode,MAPVK_VK_TO_VSC);
        if(!WriteConsoleInputW(in,&event,1,&written))return 0;
        k->bKeyDown=FALSE;
        if(!WriteConsoleInputW(in,&event,1,&written))return 0;
    }
    char line[1024];
    return edit_line(&c,line,sizeof line)&&!strcmp(line,expected);
}
int main(void){
    FreeConsole();
    if(!AllocConsole())return 1;
    ShowWindow(GetConsoleWindow(),SW_HIDE);
    // CTest may redirect the inherited handles. Isolate keystrokes in this console.
    SetStdHandle(STD_INPUT_HANDLE,CreateFileW(L"CONIN$",GENERIC_READ|GENERIC_WRITE,
        FILE_SHARE_READ|FILE_SHARE_WRITE,NULL,OPEN_EXISTING,0,NULL));
    SetStdHandle(STD_OUTPUT_HANDLE,CreateFileW(L"CONOUT$",GENERIC_READ|GENERIC_WRITE,
        FILE_SHARE_READ|FILE_SHARE_WRITE,NULL,OPEN_EXISTING,0,NULL));
    DWORD mode;GetConsoleMode(GetStdHandle(STD_INPUT_HANDLE),&mode);SetConsoleMode(GetStdHandle(STD_INPUT_HANDLE),mode&~6);
    if(!load(&c,"data/campus.tsv"))return 2;
    if(!test(L"/ro\t北\t图\t\r","/route 北门 图书馆"))return 3;
    if(!test(L"↓↓↑\r↓\r↓↓↓↓\r","/route 北门 图书馆"))return 4;
    if(!test(L"↑\r","/exit"))return 5;
    if(!test(L"/sea\t图书\t\r","/search 图书馆"))return 6;
    return 0;
}
