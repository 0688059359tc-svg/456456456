const svgNamespace='http://www.w3.org/2000/svg';

export function paylinePoints(line,count) {
  return line.slice(0,count).map((row,column)=>(column+.5)+','+(row+.5)).join(' ');
}

export function showPaylines(field,lines,wins) {
  if(!wins.length)return ()=>{};
  const layer=document.createElementNS(svgNamespace,'svg');
  layer.setAttribute('class','payline-layer');
  layer.setAttribute('viewBox','0 0 5 3');
  layer.setAttribute('preserveAspectRatio','none');
  layer.setAttribute('aria-hidden','true');
  const paths=new Set(wins.map(({line,count})=>paylinePoints(lines[line],count)));
  for(const className of ['payline-shadow','payline-stroke']){
    for(const points of paths){
      const path=document.createElementNS(svgNamespace,'polyline');
      path.setAttribute('points',points);
      path.setAttribute('class',className);
      layer.append(path);
    }
  }
  field.append(layer);
  return ()=>layer.remove();
}
