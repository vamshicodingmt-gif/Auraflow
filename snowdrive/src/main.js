import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { AfterimagePass } from 'three/addons/postprocessing/AfterimagePass.js';

const canvas = document.querySelector('#scene');
const loading = document.querySelector('#loading');
const intro = document.querySelector('#intro');
const hud = document.querySelector('#hud');
const controls = document.querySelector('#controls');
const pauseLayer = document.querySelector('#pause');
const speedText = document.querySelector('#speed');
const renderer = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:'high-performance'});
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.88;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9baeb9);
scene.fog = new THREE.FogExp2(0xc1cdd0, 0.0095);
const camera = new THREE.PerspectiveCamera(57, innerWidth/innerHeight, 0.1, 650);
camera.position.set(0, 4.2, 10.5);
const clock = new THREE.Clock();
let running = false, started = false, speed = 0, steering = 0, distance = 0, qualityHigh = true;
const MAX_SPEED_KMH = 160;
const ACCELERATION_KMH_PER_SEC = 20;
const BRAKING_KMH_PER_SEC = 42;
const COAST_DECEL_KMH_PER_SEC = 5;
const keys = {};
const clamp = THREE.MathUtils.clamp;
const rand = (a,b)=>a+Math.random()*(b-a);

// Procedural snow textures: fine bump detail + roughness variation.
function makeSurfaceMaps(base=0xf0f4f3){
  const c=document.createElement('canvas'); c.width=c.height=256;
  const ctx=c.getContext('2d'); const img=ctx.createImageData(256,256);
  for(let i=0;i<img.data.length;i+=4){const n=205+Math.random()*50;img.data[i]=n;img.data[i+1]=n;img.data[i+2]=n;img.data[i+3]=255;}
  ctx.putImageData(img,0,0);
  const normal=document.createElement('canvas');normal.width=normal.height=256;
  const nx=normal.getContext('2d');nx.fillStyle='rgb(128,128,255)';nx.fillRect(0,0,256,256);
  for(let i=0;i<1500;i++){const x=Math.random()*256,y=Math.random()*256,r=Math.random()*3+.3;nx.fillStyle='rgba(110,130,255,.12)';nx.beginPath();nx.arc(x,y,r,0,Math.PI*2);nx.fill();}
  const rough=new THREE.CanvasTexture(c);rough.wrapS=rough.wrapT=THREE.RepeatWrapping;rough.repeat.set(5,5);
  const normalMap=new THREE.CanvasTexture(normal);normalMap.wrapS=normalMap.wrapT=THREE.RepeatWrapping;normalMap.repeat.set(5,5);
  return {rough,normalMap};
}
const snowMaps=makeSurfaceMaps();
const snowMat=new THREE.MeshPhysicalMaterial({color:0xe8eff0,roughness:.92,roughnessMap:snowMaps.rough,normalMap:snowMaps.normalMap,normalScale:new THREE.Vector2(.22,.22),metalness:0,thickness:.35,attenuationColor:new THREE.Color(0xd9edf0),attenuationDistance:1.8});
const roadMat=new THREE.MeshStandardMaterial({color:0x68757b,roughness:.88,roughnessMap:snowMaps.rough,normalMap:snowMaps.normalMap,normalScale:new THREE.Vector2(.15,.15)});
const iceMat=new THREE.MeshPhysicalMaterial({color:0x9db9c2,roughness:.17,metalness:.22,clearcoat:.8,clearcoatRoughness:.12});
const trunkMat=new THREE.MeshStandardMaterial({color:0x302e2b,roughness:.96});
const pineMats=[0x263a3b,0x30494a,0x3b5554,0x405c5a].map(c=>new THREE.MeshStandardMaterial({color:c,roughness:.93,side:THREE.DoubleSide}));
const ground=new THREE.Mesh(new THREE.PlaneGeometry(260,620),snowMat);ground.rotation.x=-Math.PI/2;ground.position.set(0,-.18,-240);ground.receiveShadow=true;scene.add(ground);

// HDRI environment and pale winter sun.
const pmrem=new THREE.PMREMGenerator(renderer);
new RGBELoader().load('https://threejs.org/examples/textures/equirectangular/royal_esplanade_1k.hdr',hdr=>{
  const env=pmrem.fromEquirectangular(hdr);scene.environment=env.texture;hdr.dispose();pmrem.dispose();
},undefined,()=>{scene.environment=null;});
const hemi=new THREE.HemisphereLight(0xe4f2f7,0x66747a,1.55);scene.add(hemi);
const sun=new THREE.DirectionalLight(0xfff5e8,2.0);sun.position.set(-38,65,-32);sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);sun.shadow.camera.left=-42;sun.shadow.camera.right=42;sun.shadow.camera.top=42;sun.shadow.camera.bottom=-42;sun.shadow.camera.near=1;sun.shadow.camera.far=160;sun.shadow.bias=-.00018;sun.shadow.normalBias=.035;sun.shadow.radius=4;scene.add(sun);scene.add(sun.target);

// Road, shoulders and soft snowy banks.
const road=new THREE.Mesh(new THREE.PlaneGeometry(9.4,620),roadMat);road.rotation.x=-Math.PI/2;road.position.set(0,-.06,-240);road.receiveShadow=true;scene.add(road);
for(const x of [-5.15,5.15]){const bank=new THREE.Mesh(new THREE.BoxGeometry(1.1,.36,620),snowMat);bank.position.set(x,-.04,-240);bank.receiveShadow=true;bank.castShadow=true;scene.add(bank);}
for(const x of [-4.35,4.35]){const line=new THREE.Mesh(new THREE.BoxGeometry(.075,.012,620),new THREE.MeshBasicMaterial({color:0xe8eeee}));line.position.set(x,.006,-240);scene.add(line);}

// Lake with a true planar reflector, offset to the right of the road.
const lakeGroup=new THREE.Group();lakeGroup.position.set(23,-.12,-52);scene.add(lakeGroup);
const lake=new Reflector(new THREE.PlaneGeometry(34,82),{clipBias:.003,textureWidth:Math.min(1024,innerWidth),textureHeight:Math.min(1024,innerHeight),color:0x9bb4bd});
lake.rotation.x=-Math.PI/2;lake.position.y=.02;lakeGroup.add(lake);
const lakeEdge=new THREE.Mesh(new THREE.BoxGeometry(34,.35,82),snowMat);lakeEdge.position.y=-.22;lakeGroup.add(lakeEdge);

// Pine forest with real shadow-casting trunks and layered boughs.
const treeGeo=new THREE.ConeGeometry(1,1,7);
const trunkGeo=new THREE.CylinderGeometry(.13,.22,2.4,7);
function makeTree(x,z,scale=1){
  const g=new THREE.Group();g.position.set(x,0,z);g.scale.setScalar(scale);
  const trunk=new THREE.Mesh(trunkGeo,trunkMat);trunk.position.y=1.15;trunk.castShadow=true;trunk.receiveShadow=true;g.add(trunk);
  for(let i=0;i<4;i++){
    const h=2.8-i*.38, radius=1.55-i*.28;
    const b=new THREE.Mesh(new THREE.ConeGeometry(radius,h,8),pineMats[Math.floor(Math.random()*pineMats.length)]);
    b.position.y=2.1+i*.78;b.castShadow=true;b.receiveShadow=true;g.add(b);
    const snowCap=new THREE.Mesh(new THREE.ConeGeometry(radius*.82,h*.72,8),snowMat);
    snowCap.position.y=2.32+i*.78;snowCap.castShadow=true;g.add(snowCap);
  }
  return g;
}
const trees=[];
for(let i=0;i<76;i++){
  const z=-i*7.2-12;
  for(const side of [-1,1]){
    const x=side*rand(7.5,27);
    const t=makeTree(x,z+rand(-3,3),rand(.75,1.55));scene.add(t);trees.push(t);
  }
}
// Distant mountain silhouettes.
for(let i=0;i<13;i++){const m=new THREE.Mesh(new THREE.ConeGeometry(rand(12,24),rand(24,48),7),new THREE.MeshStandardMaterial({color:0x83979f,roughness:1}));m.position.set((i-6)*28,rand(8,15),-175-rand(0,35));m.rotation.z=rand(-.1,.1);scene.add(m);}

// A single understated winter coupe.
const car=new THREE.Group();scene.add(car);car.position.set(0,0,2.3);
const bodyMat=new THREE.MeshPhysicalMaterial({color:0x283b45,metalness:.68,roughness:.27,clearcoat:.9,clearcoatRoughness:.18});
const glassMat=new THREE.MeshPhysicalMaterial({color:0x17262c,metalness:.35,roughness:.12,clearcoat:1});
const body=new THREE.Mesh(new THREE.BoxGeometry(1.92,.62,4.05),bodyMat);body.position.y=.78;body.castShadow=true;body.receiveShadow=true;car.add(body);
const hood=new THREE.Mesh(new THREE.BoxGeometry(1.86,.23,1.12),bodyMat);hood.position.set(0,1.08,-1.34);hood.castShadow=true;car.add(hood);
const cabin=new THREE.Mesh(new THREE.BoxGeometry(1.52,.72,1.78),glassMat);cabin.position.set(0,1.39,.12);cabin.castShadow=true;car.add(cabin);
const roof=new THREE.Mesh(new THREE.BoxGeometry(1.48,.12,1.62),bodyMat);roof.position.set(0,1.79,.12);roof.castShadow=true;car.add(roof);
for(const x of [-.98,.98])for(const z of [-1.28,1.3]){const w=new THREE.Mesh(new THREE.CylinderGeometry(.39,.39,.22,20),new THREE.MeshStandardMaterial({color:0x101518,roughness:.9}));w.rotation.z=Math.PI/2;w.position.set(x,.48,z);w.castShadow=true;car.add(w);}
const headMat=new THREE.MeshBasicMaterial({color:0xe9fbff});
for(const x of [-.62,.62]){const lamp=new THREE.Mesh(new THREE.BoxGeometry(.42,.12,.04),headMat);lamp.position.set(x,.91,-2.04);car.add(lamp);
 const spot=new THREE.SpotLight(0xe5f7ff,85,48,Math.PI/7,.55,1.35);spot.position.set(x,.92,-2.08);spot.target.position.set(x*.7,.2,-22);spot.castShadow=true;spot.shadow.mapSize.set(512,512);spot.shadow.bias=-.0002;car.add(spot,spot.target);
 const beam=new THREE.Mesh(new THREE.ConeGeometry(3.2,23,24,1,true),new THREE.MeshBasicMaterial({color:0xc8e9f2,transparent:true,opacity:.055,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide}));beam.rotation.x=-Math.PI/2;beam.position.set(x,.72,-13.2);car.add(beam);
}

// Snowfall: many tiny particles with varied sizes and drift.
const snowCount=2200, snowPositions=new Float32Array(snowCount*3), snowSizes=new Float32Array(snowCount);
for(let i=0;i<snowCount;i++){snowPositions[i*3]=rand(-34,34);snowPositions[i*3+1]=rand(1,25);snowPositions[i*3+2]=rand(-160,22);snowSizes[i]=rand(.035,.13);}
const snowGeo=new THREE.BufferGeometry();snowGeo.setAttribute('position',new THREE.BufferAttribute(snowPositions,3));snowGeo.setAttribute('size',new THREE.BufferAttribute(snowSizes,1));
const snowParticles=new THREE.Points(snowGeo,new THREE.PointsMaterial({color:0xffffff,size:.09,transparent:true,opacity:.83,depthWrite:false,sizeAttenuation:true}));scene.add(snowParticles);

// Post-processing: SSAO, restrained frame persistence for gentle motion blur, and filmic grade.
const composer=new EffectComposer(renderer);composer.addPass(new RenderPass(scene,camera));
const ssao=new SSAOPass(scene,camera,innerWidth,innerHeight);ssao.kernelRadius=10;ssao.minDistance=.003;ssao.maxDistance=.12;composer.addPass(ssao);
const afterimage=new AfterimagePass();afterimage.uniforms.damp.value=.91;composer.addPass(afterimage);
const grade=new ShaderPass({uniforms:{tDiffuse:{value:null},contrast:{value:1.08},saturation:{value:.91},warmth:{value:.035}},vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',fragmentShader:'uniform sampler2D tDiffuse;uniform float contrast;uniform float saturation;uniform float warmth;varying vec2 vUv;void main(){vec4 c=texture2D(tDiffuse,vUv);vec3 col=(c.rgb-.5)*contrast+.5;float l=dot(col,vec3(.2126,.7152,.0722));col=mix(vec3(l),col,saturation);col.r+=warmth*.35;col.b-=warmth*.15;gl_FragColor=vec4(col,c.a);}'});
composer.addPass(grade);

function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);composer.setSize(innerWidth,innerHeight);}
addEventListener('resize',resize);
function onKey(e,down){const k=e.key.toLowerCase();keys[k]=down;if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();if(k==='escape'&&down&&started){running=!running;pauseLayer.classList.toggle('hidden',running);}}
addEventListener('keydown',e=>onKey(e,true));addEventListener('keyup',e=>onKey(e,false));
document.querySelector('#start').addEventListener('click',()=>{started=true;running=true;intro.classList.add('out');hud.classList.remove('hidden');controls.classList.remove('hidden');});
document.querySelector('#resume').addEventListener('click',()=>{running=true;pauseLayer.classList.add('hidden');});
document.querySelector('#quality').addEventListener('click',()=>{qualityHigh=!qualityHigh;renderer.setPixelRatio(Math.min(devicePixelRatio,qualityHigh?1.65:1));ssao.enabled=qualityHigh;document.querySelector('#quality b').textContent=qualityHigh?'HIGH':'LITE';resize();});

let frame=0;
function animate(){
 requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.04);frame+=dt;
 if(running){
  if(keys[' '] || keys.s || keys.arrowdown){
    speed=Math.max(0,speed-BRAKING_KMH_PER_SEC*dt);
  }else if(keys.w || keys.arrowup){
    speed=Math.min(MAX_SPEED_KMH,speed+ACCELERATION_KMH_PER_SEC*dt);
  }else{
    speed=Math.max(0,speed-COAST_DECEL_KMH_PER_SEC*dt);
  }
  steering=THREE.MathUtils.damp(steering,((keys.a||keys.arrowleft)?-1:0)+((keys.d||keys.arrowright)?1:0),5,dt);
  distance+=speed*dt*.19;
  car.position.x=THREE.MathUtils.damp(car.position.x,clamp(car.position.x+steering*dt*3.3,-2.9,2.9),5,dt);
  car.rotation.z=THREE.MathUtils.damp(car.rotation.z,-steering*.055,4,dt);
  car.position.y=Math.sin(frame*2.1)*.012;
  camera.position.x=THREE.MathUtils.damp(camera.position.x,car.position.x*.42,1.4,dt);
  camera.position.y=4.15+Math.sin(frame*1.1)*.035;
  camera.lookAt(car.position.x*.3,1.15,-12);
  speedText.textContent=String(Math.round(speed)).padStart(2,'0');
  trees.forEach(t=>{t.position.z+=speed*dt*.19;if(t.position.z>15)t.position.z-=trees.length>0?550:550;});
  snowParticles.position.z+=speed*dt*.05;
  const p=snowGeo.attributes.position;
  for(let i=0;i<snowCount;i++){p.array[i*3+1]-=dt*(.7+snowSizes[i]*8);p.array[i*3]+=(Math.sin(frame+i)*.0008);if(p.array[i*3+1]<0){p.array[i*3+1]=rand(12,25);p.array[i*3+2]=rand(-160,20);}}
  p.needsUpdate=true;
 }else if(!started){camera.position.x=Math.sin(frame*.09)*.28;camera.lookAt(0,1,-13);}
 composer.render();
}
animate();
setTimeout(()=>loading.classList.add('done'),900);
