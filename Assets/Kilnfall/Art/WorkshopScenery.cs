using UnityEngine;
using UnityEngine.Rendering;

namespace Kilnfall
{
    public static partial class WorkshopArt
    {
        static readonly int[] AwningTints={0xe58660,0x58a097,0xcb776a};
        static readonly int[] DockTints={0xd7a775,0xd6b98b,0xcfa187};

        public static void BuildStage(Transform parent,int chapter=0)
        {
            int theme=Mathf.Clamp(chapter,0,2);
            ConfigureLight(parent,theme);
            Place(parent,"Tiled quay "+theme,m=>Quay(m,theme));
            Place(parent,"Harbour atelier "+theme,m=>Atelier(m,theme));
            Place(parent,"Open water "+theme,m=>Waterfront(m,theme));
        }

        static Color PaintColor(int hex)
        {
            return new Color(((hex>>16)&255)/255f,((hex>>8)&255)/255f,(hex&255)/255f);
        }

        static void ConfigureLight(Transform parent,int theme)
        {
            if(!skies[theme])
            {
                skies[theme]=new Material(Resources.Load<Shader>("KilnfallSky"));
                skies[theme].SetColor("_Horizon",PaintColor(new[]{0xffdfbf,0xeedcb3,0xf8c8b6}[theme]));
                skies[theme].SetColor("_Zenith",PaintColor(new[]{0x69b5c6,0x82c5c4,0x929ac2}[theme]));
            }
            RenderSettings.skybox=skies[theme];
            RenderSettings.ambientMode=AmbientMode.Trilight;
            RenderSettings.ambientSkyColor=PaintColor(0xc9dbde);
            RenderSettings.ambientEquatorColor=PaintColor(0xb6a99c);
            RenderSettings.ambientGroundColor=PaintColor(0x897970);
            RenderSettings.fog=true;
            RenderSettings.fogColor=PaintColor(new[]{0xe5d0b2,0xd8d5b2,0xe6c1ae}[theme]);
            RenderSettings.fogMode=FogMode.Linear;
            RenderSettings.fogStartDistance=19;
            RenderSettings.fogEndDistance=85;

            var lamp=new GameObject("Harbour sunlight");
            lamp.transform.SetParent(parent,false);
            lamp.transform.rotation=Quaternion.Euler(43,-34,0);
            var sun=lamp.AddComponent<Light>();
            sun.type=LightType.Directional;
            sun.color=PaintColor(new[]{0xffecce,0xffedcf,0xffdfc6}[theme]);
            sun.intensity=.92f;
            sun.shadows=LightShadows.Soft;
            sun.shadowStrength=.72f;
            sun.shadowNormalBias=.18f;
            sun.shadowBias=.035f;
            RenderSettings.sun=sun;
        }

        static void Quay(WorkshopMesh m,int theme)
        {
            int tile=DockTints[theme];
            m.Block(P(0,-.306f,-3.28f),P(11.62f,.55f,11.9f),0xb58667,.09f);
            // Underfoot, offset slabs make a quiet horizontal pattern.
            for(int z=0;z<12;z++)
            {
                float back=2.64f-z*.985f;
                float offset=(z%2)*.578f;
                for(int x=-6;x<=5;x++)
                {
                    float left=Mathf.Max(-5.78f,x*1.156f+offset);
                    float right=Mathf.Min(5.78f,(x+1)*1.156f+offset);
                    if(right-left<.07f) continue;
                    int k=(23*(x+7)+z*13)%9;
                    int c=k==0 ? Mix(tile,0xe6c394,.22f) : k==1 ? Mix(tile,Timber,.12f) : tile;
                    m.Block(P((left+right)*.5f,-.039f,back-.4925f),
                        P(right-left-.016f,.078f,.969f),c,.009f);
                }
            }
            // Mosaic framing the play surface, mostly peripheral within the shot.
            for(int s=-1;s<=1;s+=2)
            {
                for(int j=0;j<24;j++)
                {
                    float z=2.4f-j*.486f;
                    m.Block(P(s*5.22f,.002f,z),P(.20f,.007f,.466f),(j&1)==0?Navy:Ivory);
                    m.Block(P(s*5.03f,.002f,z),P(.067f,.007f,.466f),Jade);
                }
            }
            // Front faces of the dock are exposed from water level.
            for(int i=-5;i<=5;i++)
            {
                m.Block(P(i*1.06f,-.43f,2.658f),P(1.025f,.61f,.19f),i%2==0?0xc49770:0xb88b69,.035f);
            }
            for(int s=-1;s<=1;s+=2)
                for(int z=0;z<4;z++)
                {
                    float p=2.4f-3.55f*z;
                    m.Tube(P(s*5.56f,-1.5f,p),P(s*5.56f,.30f,p),.105f,Timber,8);
                    m.Tube(P(s*5.56f,.20f,p),P(s*5.56f,.254f,p),.123f,Brass,9);
                }
        }

        static int Mix(int a,int b,float t)
        {
            Color32 c=Color.Lerp(PaintColor(a),PaintColor(b),t);
            return (c.r<<16)|(c.g<<8)|c.b;
        }

        static void Atelier(WorkshopMesh m,int theme)
        {
            int accent=AwningTints[theme];
            // Stone jetties carry the side workshops down to the waterline.
            for (int side=-1;side<=1;side+=2)
            {
                var landing=P(side*8.75f,-1.04f,2.46f);
                m.Block(landing,P(6.98f,2.00f,7.36f),0xb89c80,.11f);
                m.Block(landing+Vector3.up*.91f,P(7.05f,.22f,7.42f),Sand,.05f);
                for(int i=0;i<6;i++)
                {
                    float x=landing.x+(i-2.5f)*1.12f;
                    m.Block(P(x,-.49f,-1.24f),P(1.09f,.69f,.08f),i%2==0?0xc5a889:0xbfa184,.035f);
                }
            }
            House(m,P(-7.4f,-.06f,2.7f),4.4f,4.9f,3.6f,0xe1ae84,accent);
            House(m,P(8.30f,-.08f,4.15f),5.3f,4.0f,2.65f,0xf0c89b,accent);
            Canopy(m,P(-7.3f,2.34f,.77f),4.05f,1.25f,accent);
            Canopy(m,P(8.29f,2.36f,2.81f),4.3f,1.10f,accent);
            for(int side=-1;side<=1;side+=2)
            {
                float x=side*(side<0?6.1f:6.76f);
                var basePos=P(x,0,side<0?.12f:2.36f);
                m.Block(basePos+Vector3.up*.58f,P(1.1f,.15f,.55f),Timber,.025f);
                m.Block(basePos+P(-.38f,.27f,0),P(.08f,.54f,.36f),Umber);
                m.Block(basePos+P(.38f,.27f,0),P(.08f,.54f,.36f),Umber);
                Pot(m,basePos+P(-.24f,.662f,0),.32f,Blue);
                Pot(m,basePos+P(.22f,.662f,0),.40f,Clay);
            }
            Tree(m,P(-5.72f,-.01f,-.86f),1.16f);
            Tree(m,P(6.02f,-.01f,2.23f),1.3f);
            // A sagging cord connects the roofs. Its central clearance is above the targets.
            var last=FlagPoint(-9,theme);
            for(int i=1;i<=36;i++)
            {
                float x=-9+i*.5f;
                var cur=FlagPoint(x,theme);
                m.Tube(last,cur,.018f,Umber,5);
                if(i%2==0)
                {
                    var a=last-Vector3.up*.036f; var b=cur-Vector3.up*.036f;
                    var p=(a+b)*.5f+P(.04f,-.39f-(i%3)*.06f,.08f);
                    m.Triangle(a,b,p,(i%6)==0 ? Blue : (i%6)==2 ? Ivory : accent);
                    m.Triangle(p,b,a,(i%6)==0 ? Blue : (i%6)==2 ? Ivory : accent);
                }
                last=cur;
            }
        }

        static Vector3 FlagPoint(float x,int theme)
        {
            return P(x,5.48f+.013f*x*x+.025f*x,4.2f+.08f*x+.14f*Mathf.Sin(x*.33f+theme));
        }

        static void House(WorkshopMesh m,Vector3 at,float w,float h,float d,int plaster,int accent)
        {
            m.Block(at+Vector3.up*(h*.5f),P(w,h,d),plaster,.075f);
            m.Block(at+Vector3.up*(h-.11f),P(w+.12f,.14f,d+.1f),Ivory,.028f);
            m.Block(at+Vector3.up*(h+.02f),P(w+.22f,.13f,d+.22f),accent,.034f);
            for (int side=-1;side<=1;side+=2)
            {
                // Shutters on the inner return walls are visible from the quay.
                var wall=at+P(side*(w*.5f+.012f),0,-d*.18f);
                m.Block(wall+P(0,h*.63f,0),P(.052f,.75f,.67f),0x507f81,.024f);
                for(int slat=0;slat<5;slat++)
                    m.Block(wall+P(side*.039f,h*.63f+(slat-2)*.127f,0),
                        P(.039f,.056f,.53f),0x679494,.012f);
                m.Block(wall+P(side*.05f,h*.63f-.41f,0),P(.17f,.072f,.78f),Ivory,.022f);
            }
            float front=at.z-d*.5f-.009f;
            for(int i=0;i<3;i++)
            {
                var b=P(at.x+(i-1)*w*.29f,at.y,front);
                m.Block(b+P(0,1.02f,0),P(w*.19f,2.04f,.06f),0x556d70,.04f);
                for(int j=0;j<4;j++)
                    m.Block(b+P(0,.34f+j*.34f,-.042f),P(w*.15f,.09f,.055f),Blue,.013f);
                if(h>3.5f)
                {
                    m.Block(b+P(0,h-.84f,-.007f),P(w*.135f,.68f,.09f),0x72999a,.035f);
                    m.Block(b+P(0,h-.84f,-.071f),P(.043f,.68f,.025f),Ivory);
                    m.Block(b+P(0,h-1.20f,-.041f),P(w*.17f,.075f,.15f),Ivory);
                }
            }
        }

        static void Canopy(WorkshopMesh m,Vector3 at,float width,float depth,int color)
        {
            for(int i=0;i<11;i++)
            {
                float left=-width*.5f+width*i/11;
                float right=left+width/11;
                int ink=i%2==0?color:Ivory;
                var a=at+P(left,.34f,0); var b=at+P(right,.34f,0);
                var c=at+P(right,.10f,-depth*.65f); var d=at+P(left,.10f,-depth*.65f);
                m.Quad(d,a,b,c,ink);
                var e=at+P(left,-.08f,-depth); var f=at+P(right,-.08f,-depth);
                m.Quad(e,d,c,f,ink);
                m.Quad(e,f,f-Vector3.up*.12f,e-Vector3.up*.12f,ink);
                m.Triangle(e-Vector3.up*.12f,f-Vector3.up*.12f,(e+f)*.5f-Vector3.up*.19f,ink);
                m.Quad(c,b,a,d,ink); m.Quad(f,c,d,e,ink);
            }
            for(int s=-1;s<=1;s+=2)
            {
                var end=at+P(s*(width*.5f-.13f),-.09f,-depth);
                m.Tube(new Vector3(end.x,0,end.z),end,.037f,Timber);
            }
        }

        static void Pot(WorkshopMesh m,Vector3 at,float scale,int color)
        {
            m.Pose(at,Quaternion.identity,Vector3.one*scale);
            m.Turn(new[]{Ring(.26f,0),Ring(.34f,.10f),Ring(.47f,.64f),Ring(.48f,.75f),
                Ring(.40f,.80f),Ring(.37f,.76f),Ring(.34f,.66f),Ring(.001f,.66f)},
                new[]{color,color,Gold,color,Ivory,color,Umber},14);
            m.ResetPose();
        }

        static void Tree(WorkshopMesh m,Vector3 at,float scale)
        {
            Pot(m,at,scale,Clay);
            m.Pose(at,Quaternion.identity,Vector3.one*scale);
            var start=P(0,.65f,0);
            for(int i=0;i<9;i++)
            {
                float t=i*2.40f;
                Vector3 dir=P(Mathf.Sin(t),0,Mathf.Cos(t));
                Vector3 side=P(dir.z,0,-dir.x);
                var tip=start+dir*(.5f+.15f*Mathf.Sin(i*1.5f))+Vector3.up*(.55f+.46f*((i%3)/2f));
                var mid=Vector3.Lerp(start,tip,.53f)+Vector3.up*.18f;
                var ridge=mid+Vector3.up*.045f;
                var l=mid-side*.11f; var r=mid+side*.11f;
                int c=i%2==0?0x517e69:0x648f75;
                m.Triangle(start,l,ridge,c); m.Triangle(ridge,l,tip,c);
                m.Triangle(start,ridge,r,0x779974); m.Triangle(ridge,tip,r,0x779974);
                m.Triangle(start,r,l,c); m.Triangle(tip,l,r,c);
            }
            m.ResetPose();
        }

        static void Waterfront(WorkshopMesh m,int theme)
        {
            int sea=new[]{0x79bac0,0x8dc2b7,0x90afb7}[theme];
            m.Block(P(0,-1.84f,24),P(160,.23f,120),sea);
            // Staggered ribbons of light across the bay.
            var rng=new System.Random(631+theme);
            for(int i=0;i<115;i++)
            {
                float x=(float)(rng.NextDouble()*65-32);
                float z=(float)(rng.NextDouble()*39+3.4);
                float width=(float)rng.NextDouble()*1.6f+.32f;
                var mid=P(x,-1.716f,z);
                m.Quad(mid+P(-width,0,0),mid+P(0,0,.055f),mid+P(width,0,0),mid+P(0,0,-.054f),Mix(sea,Ivory,.37f));
            }
            for (int i=0;i<3;i++)
            {
                var center=P(-28+i*26+theme*2,-1.70f,44+i*3);
                Island(m,center,12+i*2.3f,3+i*.42f,0x94aeb0,i+theme);
            }
            Island(m,P(-16,-1.70f,22),8.3f,2.85f,0x759c9b,4);
            Island(m,P(17,-1.70f,25),9.7f,2.52f,0x91a99e,7);
            Sailboat(m,P(theme==1? -5.4f : 7.2f,-1.71f,12.2f),theme==0?1.1f:.9f,AwningTints[theme]);
            Sailboat(m,P(theme==1?5.3f:-7.8f,-1.71f,20),.8f,0xd6ab72);
            if(theme==1)
                Lighthouse(m,P(-14.4f,.42f,20f));
            else
                Lighthouse(m,P(14.2f,.10f,22.1f));
            if(theme==2)
            {
                for(int i=0;i<6;i++)
                    House(m,P(-18+i*1.28f,.34f+Mathf.Sin(i*.5f)*.62f,20.7f+i*.29f),
                        1.35f,1.1f+.24f*(i%3),1.24f,0xdba987,0xb97b65);
            }
            for(int i=0;i<6;i++)
            {
                float x=-36+i*14.2f;
                float y=5.1f+Mathf.Sin(i*2.7f)*2.8f;
                Cloud(m,P(x,y,42+i%3),2.7f+(i%3)*1.2f);
            }
        }

        static void Island(WorkshopMesh m,Vector3 at,float width,float height,int color,int seed)
        {
            var previous=at+P(-width,0,0);
            const int segments=10;
            for(int i=1;i<=segments;i++)
            {
                float u=i/(float)segments;
                float shoulder=Mathf.Sin(u*Mathf.PI);
                var top=at+P((u*2-1)*width,shoulder*height*(.82f+.19f*Mathf.Sin(seed+i*2.34f)),Mathf.Sin(i*1.9f)*.65f);
                var front=at+P((u*2-1)*width,0,-1.3f*shoulder);
                var prevFront=at+P(((i-1f)/segments*2-1)*width,0,-1.3f*Mathf.Sin((i-1f)/segments*Mathf.PI));
                m.Triangle(prevFront,previous,top,i%3==1?Mix(color,Jade,.09f):color);
                m.Triangle(prevFront,top,front,i%2==0?Mix(color,Ink,.11f):color);
                previous=top;
            }
        }

        static void Sailboat(WorkshopMesh m,Vector3 at,float scale,int color)
        {
            m.Pose(at,Quaternion.identity,Vector3.one*scale);
            var bow=P(-1.26f,.37f,0); var stern=P(1.05f,.31f,.05f);
            m.Quad(bow,stern,P(.69f,.034f,-.17f),P(-.80f,.034f,-.18f),0x815c4c);
            m.Tube(P(-.17f,.19f,0),P(-.17f,2.30f,0),.033f,Timber);
            m.Triangle(P(-.13f,2.24f,.01f),P(.97f,.51f,.01f),P(-.13f,.46f,-.03f),Ivory);
            m.Triangle(P(-.23f,1.91f,-.02f),P(-.23f,.50f,-.03f),P(-1.16f,.42f,-.01f),color);
            m.ResetPose();
        }

        static void Lighthouse(WorkshopMesh m,Vector3 at)
        {
            m.Pose(at,Quaternion.identity,Vector3.one);
            m.Turn(new[]{Ring(.74f,0),Ring(.55f,.15f),Ring(.47f,1.39f),Ring(.44f,1.87f),
                Ring(.38f,2.61f),Ring(.54f,2.66f),Ring(.54f,2.78f),Ring(.34f,2.78f),
                Ring(.34f,3.22f),Ring(.47f,3.22f),Ring(.012f,3.57f)},
                new[]{Sand,Ivory,Clay,Ivory,Clay,Clay,Clay,0x76999b,Clay,Clay},12,false);
            m.ResetPose();
        }

        static void Cloud(WorkshopMesh m,Vector3 at,float width)
        {
            Vector3[] profile={
                P(-1,0,0),P(-.90f,.12f,0),P(-.63f,.16f,0),P(-.44f,.29f,0),
                P(-.20f,.32f,0),P(.02f,.21f,0),P(.32f,.23f,0),P(.54f,.12f,0),
                P(.76f,.11f,0),P(1,0,0)
            };
            for(int i=1;i<profile.Length;i++)
            {
                var a=at+profile[i-1]*width; var b=at+profile[i]*width;
                var left=P(a.x,at.y,a.z); var right=P(b.x,at.y,b.z);
                if(i>1) m.Triangle(left,a,b,0xf1e4cf);
                if(i<profile.Length-1) m.Triangle(left,b,right,0xf1e4cf);
            }
        }
    }
}
