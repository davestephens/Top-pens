// Graphics controls are strictly visual; no physics, clocks or aiming parameters.
export const QUALITY={
 low:{label:'Low',description:'Battery saver · simpler crowd and shadows',pixel:.8,max:720,shadow:0,grass:0,crowd:0,detail:false,texture:1},
 medium:{label:'Medium',description:'Detailed turf · balanced performance',pixel:1.15,max:950,shadow:1024,grass:0,crowd:1,detail:false,texture:2},
 high:{label:'High',description:'Sharp textures · realistic lighting and crowd',pixel:1.5,max:1150,shadow:1536,grass:1700,crowd:2,detail:true,texture:4},
 ultra:{label:'Ultra',description:'Maximum turf detail · soft high-resolution shadows',pixel:2,max:1450,shadow:2048,grass:3600,crowd:3,detail:true,texture:8}
};
export const VENUES={
 night:{label:'Floodlit stadium',short:'Floodlit',description:'A packed stadium under cold floodlights.',sky:0x14253b,sun:0xd8eaff,fill:0x91b9e9,hemisphere:0xc4d7e6,power:2.25,fillPower:.9,ambient:1.45,exposure:1.04,direction:[-8,13,8],turf:[.82,.92,1.02],pitch:0xd2e5ce,weather:'clear',cold:true,source:'night'},
 arena:{label:'3D Arena',short:'3D Arena',description:'Open modern arena, rendered architecture.',sky:0x263b55,sun:0xfff0da,fill:0x9fc1ff,hemisphere:0xdce9fa,power:2.6,fillPower:.82,ambient:1.5,exposure:1.05,direction:[-10,14,7],turf:[.95,.93,.85],pitch:0xe0e1c9,weather:'clear',source:'arena'},
 sunset:{label:'Summer evening',short:'Sunset',description:'Golden-hour sun, warm grass and long shadows.',sky:0x816d66,sun:0xffc487,fill:0x8cb4ec,hemisphere:0xffdfba,power:3.0,fillPower:.62,ambient:1.25,exposure:1.05,direction:[-14,7,-5],turf:[1.08,1.0,.74],pitch:0xefe2bd,weather:'clear',source:'sunset'},
 rain:{label:'Rain-soaked night',short:'Rain arena',description:'Waterlogged grass, mist and reflected floodlights.',sky:0x182a38,sun:0xc0dbff,fill:0x8ba8c5,hemisphere:0xacbac7,power:1.75,fillPower:1.1,ambient:1.25,exposure:1.06,direction:[-9,12,6],turf:[.70,.83,.88],pitch:0xc4d8d7,weather:'rain',source:'night'},
 winter:{label:'Winter night',short:'Winter',description:'Frost on the pitch, blue-hour skies and snowfall.',sky:0x445a6c,sun:0xdcefff,fill:0xadc8e8,hemisphere:0xcfe4ec,power:2.2,fillPower:1.0,ambient:1.55,exposure:1.05,direction:[-9,12,5],turf:[.92,1.04,1.1],pitch:0xe6f3ef,weather:'snow',cold:true,source:'winter'},
 street:{label:'Street football',short:'Street',description:'A floodlit urban cage on dark artificial turf.',sky:0x303947,sun:0xffd1a4,fill:0x9fc6de,hemisphere:0xd5d3c5,power:2.2,fillPower:.85,ambient:1.2,exposure:1.0,direction:[10,9,6],turf:[.73,.81,.84],pitch:0xdbdfd1,weather:'clear',source:'street'}
};
export const qualityFor=(requested,software,mobile=false,cores=4)=>requested!=='auto'&&QUALITY[requested]?requested:software||mobile||cores<=4?'medium':'high';
