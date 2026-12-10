import {trunking, hoses} from './boundaries.js';
import '../track-3d-viewer.js';
import {routePoint} from '../track-layouts.js?v=20261017-finals-grid';

export function gpwReplayRoute(design){
  return globalThis.CobraTrack3D.sampleRoute(design.points,.19,true);
}

// Draw the backdrop in the same replay coordinates as the animated cars.
export function gpwBackdrop(plan) {
  const {items, carpet} = plan.gpwDesign;
  const points = plan.gpwRoute;
  function project(x, y) {
    const p = routePoint([1000*x/carpet.width, 650*(1-y/carpet.height)], plan);
    return p.x.toFixed(2)+','+p.y.toFixed(2);
  }
  const edges = [-1,1].map(side => points.map(p => {
    const offset = side*p.w/(Math.hypot(p.tx,p.ty)||1);
    return project(p.x-p.ty*offset,p.y+p.tx*offset);
  }));
  edges[1].reverse();
  const ribbon = edges.map(edge => 'M'+edge.join(' L')+' Z').join(' ');
  const boards = items.flatMap(item => {
    const angle = item.angle*Math.PI/180, c = Math.cos(angle), s = Math.sin(angle);
    const half = item.racestar.width/2;
    return item.racestar.sections.map(({offset,samples}) => {
      const end = offset+samples.at(-1)[0];
      const corners = [[offset,-half],[end,-half],[end,half],[offset,half]];
      const outline = corners.map(([u,v]) => project(item.x+c*u-s*v,item.y+s*u+c*v)).join(' ');
      return '<polygon points="'+outline+'" fill="#bb3936" stroke="#682a28" stroke-width="2"/>';
    });
  });
  function boundaryLayer(paths, colour, width) {
    const lines = paths.map(path => '<polyline points="' +
      path.map(([x,y]) => project(x,y)).join(' ') + '"/>');
    return '<g fill="none" stroke="' + colour + '" stroke-width="' + width +
      '" stroke-linecap="round" stroke-linejoin="round">' + lines.join('') + '</g>';
  }
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1579 987"><rect width="1579" height="987" fill="#17231e"/><path d="'+ribbon+'" fill-rule="nonzero" stroke-linejoin="round" fill="#b5bcb7" stroke="#5c665f" stroke-width="2"/>'+boards.join('')+boundaryLayer(hoses,'#af6451',3.2)+boundaryLayer(trunking,'#f4f2e8',3.8)+'</svg>';
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
}
