// the detector's arithmetic: one staff strip at a time, four numbers at once
#include <wasm_simd128.h>
#define E(n) __attribute__((export_name(n)))
typedef v128_t V; 
extern unsigned char __heap_base; static unsigned top_=0;
E("alloc") void* alloc(int n){ if(!top_) top_=(unsigned)&__heap_base; unsigned p=(top_+15)&~15u; top_=p+n; unsigned need=(top_+65535)>>16, have=__builtin_wasm_memory_size(0); if(need>have) if(__builtin_wasm_memory_grow(0,need-have)==(unsigned long)-1) return 0; return (void*)p; }
E("mark") unsigned mark(){ if(!top_) top_=(unsigned)&__heap_base; return top_; } E("release") void release(unsigned t){ top_=t; }
// out[h*w*O] = in[h*w*I] * M[I][O] + bias, O a multiple of 4
static void mul(const float*in,float*out,const float*M,const float*b,int n,int I,int O,int relu){ for(int p=0;p<n;p++){ const float*x=in+p*I; float*o=out+p*O; for(int c=0;c<O;c+=16){ int m=O-c<16?O-c:16; V a0=wasm_v128_load(b+c),a1=wasm_f32x4_splat(0),a2=a1,a3=a1; const float*w=M+c; if(m>4)a1=wasm_v128_load(b+c+4); if(m>8)a2=wasm_v128_load(b+c+8); if(m>12)a3=wasm_v128_load(b+c+12);
   if(m==16) for(int k=0;k<I;k++,w+=O){ V v=wasm_v128_load32_splat(x+k); a0=wasm_f32x4_add(a0,wasm_f32x4_mul(v,wasm_v128_load(w))); a1=wasm_f32x4_add(a1,wasm_f32x4_mul(v,wasm_v128_load(w+4))); a2=wasm_f32x4_add(a2,wasm_f32x4_mul(v,wasm_v128_load(w+8))); a3=wasm_f32x4_add(a3,wasm_f32x4_mul(v,wasm_v128_load(w+12))); }
   else for(int k=0;k<I;k++,w+=O){ V v=wasm_v128_load32_splat(x+k); a0=wasm_f32x4_add(a0,wasm_f32x4_mul(v,wasm_v128_load(w))); if(m>4)a1=wasm_f32x4_add(a1,wasm_f32x4_mul(v,wasm_v128_load(w+4))); if(m>8)a2=wasm_f32x4_add(a2,wasm_f32x4_mul(v,wasm_v128_load(w+8))); if(m>12)a3=wasm_f32x4_add(a3,wasm_f32x4_mul(v,wasm_v128_load(w+12))); }
   V z=wasm_f32x4_splat(0); if(relu){a0=wasm_f32x4_max(a0,z);a1=wasm_f32x4_max(a1,z);a2=wasm_f32x4_max(a2,z);a3=wasm_f32x4_max(a3,z);} wasm_v128_store(o+c,a0); if(m>4)wasm_v128_store(o+c+4,a1); if(m>8)wasm_v128_store(o+c+8,a2); if(m>12)wasm_v128_store(o+c+12,a3); } } }
// first layer: 3x3 over 16 channels, padded with nothing at the edges
E("first") void first(const float*in,float*out,const float*M,const float*b,int h,int w,int C){ float t[144]; for(int y=0;y<h;y++) for(int x=0;x<w;x++){ int k=0; for(int c=0;c<16;c++) for(int j=-1;j<2;j++) for(int i=-1;i<2;i++) t[k++]=(y+j<0||y+j>=h||x+i<0||x+i>=w)?0:in[((y+j)*w+x+i)*16+c]; mul(t,out+(y*w+x)*C,M,b,1,144,C,1); } }
// one layer: each channel by itself 3x3 with gaps of d, then across channels, added to what was there
E("layer") void layer(float*x,float*tmp,const float*D,const float*M,const float*b,int h,int w,int C,int d,float*tmp2){ for(int y=0;y<h;y++) for(int q=0;q<w;q++){ float*o=tmp+(y*w+q)*C; for(int c=0;c<C;c+=4){ V a=wasm_f32x4_splat(0); for(int j=0;j<3;j++){ int yy=y+(j-1)*d; if(yy<0||yy>=h) continue; for(int i=0;i<3;i++){ int xx=q+(i-1)*d; if(xx<0||xx>=w) continue; a=wasm_f32x4_add(a,wasm_f32x4_mul(wasm_v128_load(x+(yy*w+xx)*C+c),wasm_v128_load(D+(j*3+i)*C+c))); } } wasm_v128_store(o+c,a); } }
  mul(tmp,tmp2,M,b,h*w,C,C,1); int n=h*w*C; for(int i=0;i<n;i+=4) wasm_v128_store(x+i,wasm_f32x4_add(wasm_v128_load(x+i),wasm_v128_load(tmp2+i))); }
E("last") void last(const float*in,float*out,const float*M,const float*b,int n,int C,int O){ mul(in,out,M,b,n,C,O,0); }
