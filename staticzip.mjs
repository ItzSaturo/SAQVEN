// ZIP store method for already validated flat static files.
export function staticZip(entries){
 const enc=new TextEncoder(), chunks=[], central=[];let offset=0,centralSize=0;
 const record=(size)=>{const bytes=new Uint8Array(size);return [bytes,new DataView(bytes.buffer)]};
 const crc=bytes=>{let n=0xffffffff;for(const b of bytes){n^=b;for(let i=0;i<8;i++)n=n>>>1^((n&1)?0xedb88320:0)}return (n^0xffffffff)>>>0};
 for(const [name,bytes] of entries){
  const path=enc.encode(name),sum=crc(bytes),[h,v]=record(30);
  v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint32(14,sum,true);v.setUint32(18,bytes.length,true);v.setUint32(22,bytes.length,true);v.setUint16(26,path.length,true);
  const [c,w]=record(46);w.setUint32(0,0x02014b50,true);w.setUint16(4,20,true);w.setUint16(6,20,true);w.setUint32(16,sum,true);w.setUint32(20,bytes.length,true);w.setUint32(24,bytes.length,true);w.setUint16(28,path.length,true);w.setUint32(42,offset,true);
  chunks.push(h,path,bytes);central.push(c,path);offset+=h.length+path.length+bytes.length;centralSize+=c.length+path.length;
 }
 const [end,e]=record(22);e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 return new Blob([...chunks,...central,end],{type:"application/zip"});
}
