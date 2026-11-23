'use client';
import {useEffect,useState} from 'react';
export type ReadingSize='normal'|'large'|'extra';
const KEY='nhip-hoc:reading-size:v1';
export function useReadingSize(){
  const [size,setSize]=useState<ReadingSize>('normal');
  useEffect(()=>{try{const saved=localStorage.getItem(KEY);if(saved==='large'||saved==='extra')setSize(saved)}catch{}},[]);
  useEffect(()=>{document.documentElement.dataset.readingSize=size},[size]);
  function change(next:ReadingSize){setSize(next);try{localStorage.setItem(KEY,next)}catch{}}
  return {size,change};
}
export function ReadingSizeControl({size,onChange,compact=false}:{size:ReadingSize;onChange:(size:ReadingSize)=>void;compact?:boolean}){
  return <label className={compact?'reading-control compact':'reading-control'}><span aria-hidden="true">Aa</span><span className={compact?'sr-only':''}>Cỡ chữ</span><select aria-label="Cỡ chữ giao diện" value={size} onChange={event=>onChange(event.target.value as ReadingSize)}><option value="normal">Vừa</option><option value="large">Lớn</option><option value="extra">Rất lớn</option></select></label>
}
