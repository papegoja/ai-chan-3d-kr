import {crc32,deflateSync} from 'node:zlib'

function chunk(type,bytes){
  const result=Buffer.alloc(12+bytes.length)
  result.writeUInt32BE(bytes.length,0)
  result.write(type,4)
  bytes.copy(result,8)
  result.writeUInt32BE(crc32(result.subarray(4,8+bytes.length)),8+bytes.length)
  return result
}

// Lossless RGB with horizontal differencing on each scanline.
export function rgbMap(w,h,paint){
  const stride=w*3+1,rows=Buffer.alloc(h*stride)
  const header=Buffer.alloc(13)
  header.writeUInt32BE(w);header.writeUInt32BE(h,4)
  header[8]=8;header[9]=2
  for(let j=0;j<h;j++){
    const row=j*stride
    rows[row]=1
    const prev=[0,0,0]
    for(let i=0;i<w;i++){
      const c=paint(i,j)
      for(let k=0;k<3;k++){
        const byte=Math.min(255,Math.max(0,Math.round(c[k])))
        rows[row+3*i+k+1]=(byte-prev[k])&255
        prev[k]=byte
      }
    }
  }
  return Uint8Array.from(Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(rows)),chunk('IEND',Buffer.alloc(0))]))
}
