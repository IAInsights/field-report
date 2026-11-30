const lines = {
  plus:'M12 5v14M5 12h14', layers:'m3 7 9-5 9 5-9 5z M3 12l9 5 9-5 M3 17l9 5 9-5',
  globe:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM2 12h20M12 2q-8 10 0 20 8-10 0-20Z',
  "file-text":'M6 3h9l4 4v14H6zM14 3v5h5M9 12h7M9 16h5',
  search:'M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z',
  activity:'M2 12h5l3-8 4 16 3-8h5', 'clipboard-list':'M9 5H5v16h14V5h-4M9 3h6v4H9zM8 11h8M8 15h6',
  eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
  users:'M2 20v-2a5 5 0 0 1 5-5h3a5 5 0 0 1 5 5v2M12 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM16 4a4 4 0 0 1 0 8M17 14a5 5 0 0 1 5 5v1',
  copy:'M8 8h13v13H8z M4 16H3V3h13v1',link:'m10 13 4-4M9 15l-2 2a3 3 0 1 1-4-4l4-4a3 3 0 0 1 4 0M15 9l2-2a3 3 0 0 0-4-4L9 7',
  'arrow-left':'m10 5-7 7 7 7M3 12h18','arrow-up':'m5 10 7-7 7 7M12 3v18','arrow-down':'m5 14 7 7 7-7M12 21V3',
  'trash-2':'M3 6h18M8 6V3h8v3M5 6l1 15h12l1-15M10 10v7M14 10v7',
  save:'M3 3h15l3 3v15H3zM7 3v6h10V3M7 21v-8h10v8',upload:'M12 16V3m-6 6 6-6 6 6M3 16v5h18v-5',
  pencil:'m3 17 12-12 4 4L7 21l-5 1zM13 7l4 4',mail:'M3 5h18v14H3zM3 6l9 7 9-7',
  lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3', logout:'M9 3H4v18h5M9 12h12m-5-5 5 5-5 5',
  chart:'M3 3v18h18M7 16v-4m5 4V7m5 9v-6',check:'m4 12 5 5L20 6',user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM3 21a9 9 0 0 1 18 0',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
};
export function icon(name,size=20) {
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  for(const [key,val] of Object.entries({viewBox:'0 0 24 24',width:size,height:size,fill:'none',stroke:'currentColor','stroke-width':'1.7','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'})) svg.setAttribute(key,val);
  const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',lines[name]||lines['file-text']);svg.append(path);return svg;
}
