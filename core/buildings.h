#pragma once
#include "campus.h"
enum { BASE=44, MAX_MODEL=12*1024*1024 };
typedef struct { char name[96],format[4]; double x,z,width,yaw; } Building;
bool refresh(Campus *c, Building *models);
bool stage_model(const char *path);
void model_path(char *path,int id);
void aliases_read(char names[][64],int count);
