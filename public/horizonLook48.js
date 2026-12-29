// Mapped geometry uses metres on each wall or roof. Keep the two projected
// axes separate: an almost edge-on wall can still show a dozen storeys.
// Integrate a centred stripe over the pixel, converging to its area rather
// than turning off the windows when a single bay falls below a pixel.
export const shading48=`
float stripe48(float t,float fill,float span){
  float width=clamp(span,.002,1.);
  float x=fract(t+.5*fill);
  float a=x-.5*width,b=x+.5*width;
  float left=floor(a)*fill+min(fract(a),fill);
  float right=floor(b)*fill+min(fract(b),fill);
  return mix(clamp((right-left)/width,0.,1.),fill,smoothstep(.52,.96,width));
}
`

// Broad runs of bleaching, shaded drain channels and oxidised repairs.
// The local roof axes and paint variants match material47 at the handoff.
export const roofs48=`
  float weather48=smoothstep(.59,2.06,blur);
  if(weather48>.0){
    vec2 period48=vec2(8.+11.*phase47,14.+14.*az47);
    vec2 run48=planks47/period48+vec2(.37*az47,.49*phase47);
    vec2 aa48=(phase47>.55?pixel48.yx:pixel48)/period48;
    float seam48=stripe48(run48.x,.11,aa48.x);
    float repair48=stripe48(run48.x-.29,.33,aa48.x)*stripe48(run48.y,.48,aa48.y);
    float exposure48=1.-smoothstep(.18,.84,max(aa48.x,aa48.y));
    float aged48=faHash(floor(run48+.5)+floor(seed*477.));
    float grade48=(aged48-.5)*exposure48;
    float slope48=type==4.? .87+.19*az47 : .96+.08*phase47;
    vec3 dust48=mix(vec3(.77,.75,.73),vec3(1.17,1.14,1.07),fract(seed*193.1));
    vec3 oxide48=az47<.126?vec3(.59,.81,1.17):az47<.275?vec3(1.21,.68,.48):dust48;
    vec3 paint48=type==4.?dust48:mix(oxide48,dust48,type==1.?.72:.24);
    float tone48=slope48+.39*grade48-.32*seam48+(.54*phase47-.35)*repair48;
    cap*=mix(vec3(1.),paint48*tone48,weather48);
  }
`

// Blend to the grouped bays *after* the material and interior passes.
// The visible surface always uses the same wall dimensions and floor count.
export const walls48=`
  if(range48>.0 && width47>1.4 && height47>1.5){
    bool glass48=type==1.,depot48=type==2.;
    float course48=fract(seed*19.033);
    vec2 span48=vec2(width47,height47);
    float gap48=glass48?1.61+.81*course48:depot48?7.25+2.6*course48:3.2+1.41*course48;
    float floor48=glass48?3.62+.61*course48:3.+.35*course48;
    vec2 bays48=max(vec2(1.),floor(span48/vec2(gap48,floor48)+vec2(.5,.41)));
    vec2 rate48=bays48/span48;
    vec2 cell48=p*rate48;
    vec2 size48=pixel48*rate48;
    float ribbon48=step(.63,course48)*step(10.,width47);
    float horizontal48=stripe48(cell48.x-.5,glass48?.87:mix(.47+.22*seed,.86,ribbon48),size48.x);
    float vertical48=stripe48(cell48.y-.5,glass48?.66+.09*seed:.49+.08*course48,size48.y);
    float window48=horizontal48*vertical48;
    // One stairwell or service bay every 3-6 windows. A larger floor
    // group remains readable after individual slab edges are filtered.
    vec2 group48=vec2(3.+floor(4.*phase47),2.+floor(3.*az47));
    vec2 suite48=cell48/group48;
    vec2 px48=size48/group48;
    float spine48=stripe48(suite48.x+phase47,.145+.085*az47,px48.x);
    float terrace48=stripe48(suite48.y,.116+.08*course48,px48.y);
    float elevation48=clamp(p.y/height47,0.,1.);
    float gradient48=.64+.48*elevation48;
    float shelter48=1.-.31*spine48-.23*terrace48;
    float base48=smoothstep(-.2,2.8+min(pixel48.y,5.),p.y);
    float bayShade48=faHash(floor(suite48)+floor(seed*289.));
    float resolve48=1.-smoothstep(.24,.86,max(px48.x,px48.y));
    float variation48=(bayShade48-.5)*resolve48;
    vec3 facade48=distant;
    if(depot48){
      float loading48=stripe48(cell48.x-.5,.67,size48.x);
      float doors48=1.-smoothstep(3.1-.45*pixel48.y,4.6+.45*pixel48.y,p.y);
      facade48*=1.-.39*loading48*doors48+.13*variation48-.18*spine48;
    }else if(night41<1.){
      // Broad shadows on inset masonry and occlusion from the street.
      float glazing48=glass48?.28:.52;
      facade48*=gradient48*shelter48*(1.12+.24*variation48-glazing48*window48);
      if(glass48){
        vec3 eye48=normalize(eye41);
        vec3 ray48=reflect(eye48,face41);
        float slope48=1.-clamp(abs(dot(eye48,face41)),0.,1.);
        float mirror48=.24+.39*slope48*slope48;
        float horizon48=smoothstep(-.27,.1,ray48.y+.27*elevation48-.084+.065*variation48);
        vec3 sky48=vec3(.31,.49,.68);
        #ifdef SKY41
          vec2 dome48=vec2(fract(atan(ray48.z,-ray48.x)*.159155),
              .5+.31831*asin(clamp(ray48.y+.15*elevation48,.01,.992)));
          sky48=mix(sky48,textureLod(sky41,dome48,4.5).rgb,.79);
        #endif
        vec3 city48=vec3(.032,.055,.079)*(.81+.69*elevation48+.43*variation48);
        vec3 view48=mix(city48,sky48*(vec3(.44,.62,.73)+finish),horizon48);
        float spec48=max(0.,dot(ray48,sun41));
        spec48=smoothstep(.955,1.,spec48);
        view48+=vec3(.74,.51,.26)*spec48*spec48;
        facade48=mix(facade48,view48*glow*shelter48,mirror48*window48);
      }
    }
    facade48*=.76+.24*base48;
    // Night windows resolve into occupied suites and, at extreme range,
    // their area-weighted light. A dim tower still has darker service floors.
    if(night41>.0&&!depot48){
      float chance48=.17+.28*fract(seed*39.117);
      float occupied48=mix(chance48,smoothstep(.94-chance48,1.06-chance48,bayShade48),resolve48);
      float room48=faHash(floor(cell48)+floor(seed*744.));
      float single48=1.-smoothstep(.14,.57,max(size48.x,size48.y));
      occupied48=mix(occupied48,step(1.-chance48,.34*bayShade48+.66*room48),single48*.8);
      float dark48=1.-.82*spine48-.67*terrace48+.55*spine48*terrace48;
      float warmth48=smoothstep(.3,.84,az47+.28*variation48);
      vec3 light48=mix(vec3(1.,.52,.214),vec3(.51,.76,1.),warmth48);
      float lit48=occupied48*window48*dark48*base48;
      facade48+=light48*night41*lit48*(glass48?.59:.73);
    }
    distant=mix(distant,facade48,range48);
  }
`
