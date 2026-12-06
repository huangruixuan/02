// 零依赖生成 PNG 图标：粉紫渐变背景 + 白色五角星
const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

function crc32(buf){
  let c, crc = 0xffffffff;
  for (let n=0;n<buf.length;n++){
    c = (crc ^ buf[n]) & 0xff;
    for (let k=0;k<8;k++) c = c & 1 ? (0xedb88320 ^ (c>>>1)) : (c>>>1);
    crc = (crc>>>8) ^ c;
  }
  return (crc ^ 0xffffffff) >>> 0;
}
function chunk(type, data){
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length,0);
  const t = Buffer.from(type,'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t,data])),0);
  return Buffer.concat([len,t,data,crc]);
}
function png(width, height, rgba){
  const sig = Buffer.from([137,80,78,71,13,10,26,10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width,0); ihdr.writeUInt32BE(height,4);
  ihdr[8]=8; ihdr[9]=6; ihdr[10]=0; ihdr[11]=0; ihdr[12]=0;
  const raw = Buffer.alloc((width*4+1)*height);
  for (let y=0;y<height;y++){
    raw[y*(width*4+1)] = 0;
    rgba.copy(raw, y*(width*4+1)+1, y*width*4, (y+1)*width*4);
  }
  const idat = zlib.deflateSync(raw, {level:9});
  return Buffer.concat([sig, chunk('IHDR',ihdr), chunk('IDAT',idat), chunk('IEND',Buffer.alloc(0))]);
}
// 五角星顶点
function starPoints(cx, cy, outer, inner){
  const pts=[]; const rot=-Math.PI/2;
  for (let i=0;i<10;i++){
    const r = i%2===0?outer:inner;
    const a = rot + i*Math.PI/5;
    pts.push([cx+Math.cos(a)*r, cy+Math.sin(a)*r]);
  }
  return pts;
}
function inPoly(x,y,pts){
  let inside=false;
  for(let i=0,j=pts.length-1;i<pts.length;j=i++){
    const xi=pts[i][0],yi=pts[i][1],xj=pts[j][0],yj=pts[j][1];
    if(((yi>y)!=(yj>y)) && (x < (xj-xi)*(y-yi)/(yj-yi)+xi)) inside=!inside;
  }
  return inside;
}
function makeIcon(size, rounded){
  const buf = Buffer.alloc(size*size*4);
  const c1=[247,120,186], c2=[163,113,247]; // #f778ba -> #a371f7
  const star = starPoints(size/2, size*0.5, size*0.34, size*0.14);
  const radius = size*0.22;
  for (let y=0;y<size;y++){
    for (let x=0;x<size;x++){
      const i=(y*size+x)*4;
      // 圆角/圆形裁剪
      let inside=true;
      if (rounded){
        const dx=Math.min(x, size-1-x), dy=Math.min(y, size-1-y);
        if (dx<radius && dy<radius){
          const ddx=radius-dx, ddy=radius-dy;
          if (ddx*ddx+ddy*ddy > radius*radius) inside=false;
        }
      }
      if(!inside){ buf[i+3]=0; continue; }
      const t=(x/size*0.5 + y/size*0.5);
      let r=Math.round(c1[0]*(1-t)+c2[0]*t);
      let g=Math.round(c1[1]*(1-t)+c2[1]*t);
      let b=Math.round(c1[2]*(1-t)+c2[2]*t);
      if (inPoly(x,y,star)){ r=g=b=255; }
      buf[i]=r; buf[i+1]=g; buf[i+2]=b; buf[i+3]=255;
    }
  }
  return png(size,size,buf);
}
const out = path.join(__dirname,'public');
fs.writeFileSync(path.join(out,'icon-512.png'), makeIcon(512,true));
fs.writeFileSync(path.join(out,'icon-192.png'), makeIcon(192,true));
console.log('icons generated');
