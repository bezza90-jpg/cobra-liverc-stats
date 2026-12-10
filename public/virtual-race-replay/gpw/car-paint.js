const ns = 'http://www.w3.org/2000/svg';
let nextId = 0;

function element(tag, attrs = {}) {
  const node = document.createElementNS(ns, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  return node;
}

// Coordinates follow each class template in its original image space.
const masks = {
  two: { width: 348, height: 248, wing: '0,38 44,48 82,37 88,16 126,23 133,44 115,62 78,76 46,84 0,63',
    shell: '98,134 102,108 116,103 98,85 139,93 168,91 226,87 249,111 289,120 290,140 264,150 257,170 167,160 121,147' },
  four: { width: 376, height: 264, wing: '18,47 55,54 100,37 106,16 148,20 154,36 143,58 110,77 78,88 22,79',
    shell: '115,148 118,113 137,98 176,91 194,79 247,80 265,94 306,116 316,129 296,146 276,158 266,185 179,167' }
};

export function paintGpwCar(image, paint, category) {
  const m = category === '4-Wheel Drive Buggy' ? masks.four : masks.two;
  const id = 'gpw-paint-' + nextId++;
  const svg = element('svg', { x:-36, y:-25, width:72, height:50, viewBox:'0 0 '+m.width+' '+m.height });
  const defs = element('defs');
  svg.append(defs);
  const original = image.cloneNode(false);
  for (const [name,value] of Object.entries({x:0,y:0,width:m.width,height:m.height})) original.setAttribute(name,value);
  svg.append(original);
  const filters = new Map();
  function layer(parent, colour, points, transform = '') {
    if (!filters.has(colour)) {
      const filter = element('filter', { id:id+'-c'+filters.size, 'color-interpolation-filters':'sRGB' });
      const rgb = [1,3,5].map(i=>parseInt(colour.slice(i,i+2),16)/255);
      filter.append(element('feColorMatrix',{type:'matrix',values:rgb.map((v,i)=>[0,1,2].map(j=>i===j?v:0).join(' ')+' 0 0').join(' ')+' 0 0 0 1 0'}));
      defs.append(filter);
      filters.set(colour,filter.id);
    }
    const clip = element('clipPath',{id:id+'-p'+defs.childElementCount});
    clip.append(element('polygon',transform?{points,transform}:{points}));
    defs.append(clip);
    const group = element('g',{'clip-path':'url(#'+clip.id+')'});
    const sprite = original.cloneNode(false);
    sprite.setAttribute('filter','url(#'+filters.get(colour)+')');
    group.append(sprite);
    parent.append(group);
    return group;
  }
  const {color,accentColor,secondaryColor,tertiaryColor,colorLayout} = paint;
  const shell = layer(svg,color,m.shell);
  layer(svg,colorLayout==='flames'?color:colorLayout==='front-accent'?tertiaryColor:accentColor,m.wing);
  if (colorLayout==='rear-wing') return svg;
  // Normalise the graphics to each shell while clipping to its outline.
  const transform = m===masks.four?'translate(115 80) scale(2.01 1.05)':'translate(98 85) scale(1.92 .85)';
  function patch(colour,points) {
    const placement = colorLayout==='flames' ? transform+' translate(100 0) scale(-1 1)' : transform;
    layer(shell,colour,points,placement);
  }
  if (colorLayout==='rear-panel') patch(accentColor,'0,0 34,0 21,100 0,100');
  else if (colorLayout==='flames') {
    patch(accentColor,'0,0 37,0 74,39 36,23 87,62 48,48 76,78 30,59 52,86 0,65');
    patch(tertiaryColor,'0,8 26,14 48,30 24,24 62,53 17,34 40,56 0,33');
  } else if (accentColor!==color) {
    patch(secondaryColor,'3,0 48,0 77,72 49,67');
    patch(accentColor,'4,28 30,31 76,91 45,83');
  }
  return svg;
}
