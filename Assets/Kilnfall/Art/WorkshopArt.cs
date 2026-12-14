using System;
using System.Collections.Generic;
using UnityEngine;

namespace Kilnfall
{
    public static partial class WorkshopArt
    {
        const int Ink=0x243f49, Navy=0x195367, Blue=0x237c8a, Jade=0x529f99;
        const int Clay=0xc96f51, Sand=0xf1ce99, Ivory=0xffedc7;
        const int Gold=0xe2ad55, Brass=0xa97945, Umber=0x88513f, Timber=0xb77147;

        static readonly Dictionary<string,Mesh> Library = new Dictionary<string,Mesh>();
        static Material matte, glazed;
        static readonly Material[] skies = new Material[3];

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void ReleaseCache()
        {
            foreach (var mesh in Library.Values) if (mesh) UnityEngine.Object.Destroy(mesh);
            Library.Clear();
            if (matte) UnityEngine.Object.Destroy(matte);
            if (glazed) UnityEngine.Object.Destroy(glazed);
            for (int i=0;i<skies.Length;i++)
            {
                if (skies[i]) UnityEngine.Object.Destroy(skies[i]);
                skies[i]=null;
            }
            matte=glazed=null;
        }

        static Vector3 P(float x,float y,float z) { return new Vector3(x,y,z); }
        static Vector2 Ring(float radius,float y) { return new Vector2(radius,y); }
        static int Cycle(int n,int count) { return ((n%count)+count)%count; }

        static Material Finish(bool shiny)
        {
            var material=shiny ? glazed : matte;
            if (material) return material;
            material=new Material(Resources.Load<Shader>("KilnfallGlaze"));
            material.name=shiny ? "Fired ceramic" : "Harbour paint";
            material.SetFloat("_Smoothness",shiny ? .5f : .15f);
            if (shiny) glazed=material; else matte=material;
            return material;
        }

        static void Place(Transform parent,string key,Action<WorkshopMesh> sculpt,bool shiny=false)
        {
            if (!Library.TryGetValue(key,out var mesh) || !mesh)
            {
                var builder=new WorkshopMesh();
                sculpt(builder);
                mesh=builder.Finish(key);
                Library[key]=mesh;
            }
            var part=new GameObject(key);
            part.transform.SetParent(parent,false);
            part.AddComponent<MeshFilter>().sharedMesh=mesh;
            part.AddComponent<MeshRenderer>().sharedMaterial=Finish(shiny);
        }

        public static void BuildTarget(Transform parent,string kind,int variant=0)
        {
            int v=Cycle(variant,3);
            if (string.Equals(kind,"Stone",StringComparison.OrdinalIgnoreCase))
                Place(parent,"Carved ballast "+v,m=>Stone(m,v));
            else if (string.Equals(kind,"Wood",StringComparison.OrdinalIgnoreCase))
                Place(parent,"Shipping crate "+v,m=>Crate(m,v));
            else
                Place(parent,"Glazed amphora "+v,m=>Jar(m,v),true);
        }

        static void Jar(WorkshopMesh m,int variant)
        {
            int body=new[]{Navy,0xb65c45,0x498776}[variant];
            int shoulder=new[]{Blue,0xd57b52,0x5aa28b}[variant];
            m.Turn(new[]{
                Ring(.001f,-.50f),Ring(.27f,-.50f),Ring(.29f,-.46f),Ring(.25f,-.42f),
                Ring(.33f,-.33f),Ring(.40f,-.23f),Ring(.425f,-.14f),Ring(.433f,-.11f),
                Ring(.443f,-.065f),Ring(.445f,.09f),Ring(.44f,.125f),Ring(.435f,.145f),
                Ring(.412f,.22f),Ring(.36f,.28f),Ring(.22f,.355f),Ring(.205f,.41f),
                Ring(.255f,.435f),Ring(.27f,.46f),Ring(.27f,.483f),Ring(.25f,.50f),
                Ring(.196f,.50f),Ring(.183f,.465f),Ring(.17f,.38f),Ring(.001f,.37f)
            },new[]{body,Gold,body,body,body,body,Gold,Ivory,Ivory,Gold,body,shoulder,shoulder,
                shoulder,body,Gold,shoulder,Gold,Ivory,Ivory,body,Ink,Ink},36);

            for (int i=0;i<18;i++)
            {
                float t=i*2*Mathf.PI/18;
                var a=OnRing(t-.125f,.012f,.451f);
                var b=OnRing(t,.089f,.451f);
                var c=OnRing(t+.125f,.012f,.451f);
                var d=OnRing(t,-.059f,.451f);
                m.Quad(a,d,c,b,(i&1)==0 ? body : shoulder);
            }
            for(int side=-1;side<=1;side+=2)
            {
                var a=P(side*.207f,.406f,0); var b=P(side*.34f,.42f,0);
                var c=P(side*.438f,.36f,0); var d=P(side*.454f,.262f,0);
                var e=P(side*.403f,.171f,0);
                m.Tube(a,b,.031f,Gold); m.Tube(b,c,.031f,shoulder);
                m.Tube(c,d,.033f,body); m.Tube(d,e,.035f,shoulder);
            }
        }

        static Vector3 OnRing(float t,float y,float r)
        {
            return P(Mathf.Sin(t)*r,y,Mathf.Cos(t)*r);
        }

        static void Crate(WorkshopMesh m,int variant)
        {
            int[] slats={0xcd9568,0xddaa75,0xc88e62,0xd79e68};
            int trim=new[]{0x835442,0x76563f,0x965d42}[variant];
            m.Block(Vector3.zero,Vector3.one*.90f,Umber,.045f);
            for(int side=0;side<4;side++)
            {
                m.Pose(Vector3.zero,Quaternion.Euler(0,side*90,0),Vector3.one);
                for (int i=0;i<4;i++)
                {
                    float x=(i-1.5f)*.207f;
                    m.Block(P(x,0,-.448f),P(.199f,.79f,.041f),slats[(i+variant+side)%4],.009f);
                    float scratch=.11f+.045f*((i+side)%3);
                    m.Block(P(x+.045f,-.07f+(.05f*i),-.4695f),P(.007f,scratch,.003f),0xb98052);
                }
                m.Block(P(-.416f,0,-.453f),P(.117f,.97f,.077f),trim,.018f);
                m.Block(P(.416f,0,-.453f),P(.117f,.97f,.077f),trim,.018f);
                for(int sign=-1;sign<=1;sign+=2)
                {
                    m.Block(P(0,sign*.421f,-.454f),P(.79f,.113f,.077f),Timber,.014f);
                    for(int i=-1;i<=1;i+=2)
                        m.Tube(P(i*.416f,sign*.405f,-.491f),P(i*.416f,sign*.405f,-.496f),.025f,Ink,8);
                }
                var sideTurn = Quaternion.Euler(0,side*90,0);
                m.Pose(sideTurn*P(0,0,-.474f),sideTurn*Quaternion.Euler(0,0,45),Vector3.one);
                m.Block(Vector3.zero,P(.105f,.99f,.039f),slats[(side+2)%4],.009f);
            }
            m.ResetPose();
            for(int i=0;i<4;i++)
            {
                m.Block(P((i-1.5f)*.234f,.463f,0),P(.224f,.062f,.934f),slats[(i+2)%4],.012f);
                m.Block(P((i-1.5f)*.234f,-.476f,0),P(.224f,.046f,.92f),slats[(i+1)%4],.008f);
            }
        }

        static void Stone(WorkshopMesh m,int variant)
        {
            int body=new[]{0x849caa,0x799697,0xa79f97}[variant];
            int border=new[]{0x627f8c,0x5c7c7e,0x8b827a}[variant];
            int face=new[]{0x9bafb4,0x97b2ab,0xbbafa2}[variant];
            m.Block(Vector3.zero,P(.98f,.995f,.98f),body,.104f);
            for(int side=0;side<4;side++)
            {
                m.Pose(Vector3.zero,Quaternion.Euler(0,side*90,0),Vector3.one);
                // Incised maker's mark, a sun rising out of three waves.
                for(int i=0;i<3;i++)
                {
                    float half=.19f-.04f*i;
                    m.Block(P(0,-.106f-i*.04f,-.491f),P(half*2,.015f,.004f),border);
                }
                var sun=P(0,.038f,-.492f);
                m.Tube(sun,sun+Vector3.back*.003f,.079f,face,12);
                for (int i=0;i<5;i++)
                {
                    float t=(.12f+i*.19f)*Mathf.PI;
                    var ray=P(Mathf.Cos(t),Mathf.Sin(t),0);
                    m.Tube(sun+ray*.109f,sun+ray*.146f,.008f,face,4);
                }
                m.Block(P(0,.273f,-.491f),P(.67f,.018f,.003f),border);
                m.Block(P(0,.292f,-.491f),P(.65f,.011f,.003f),face);
            }
            m.ResetPose();
        }

        public static void BuildLauncher(Transform aimPivot)
        {
            Place(aimPivot,"Slipcaster",Launcher,true);
        }

        static void Launcher(WorkshopMesh m)
        {
            for(int s=-1;s<=1;s+=2)
            {
                m.Pose(P(s*.348f,-.225f,-.08f),Quaternion.FromToRotation(Vector3.up,Vector3.right*s),Vector3.one);
                m.Turn(new[]{Ring(.001f,-.065f),Ring(.287f,-.065f),Ring(.305f,-.04f),
                    Ring(.305f,.038f),Ring(.284f,.064f),Ring(.215f,.066f),Ring(.202f,.082f),
                    Ring(.07f,.082f),Ring(.066f,.104f),Ring(.001f,.108f)},
                    new[]{Timber,Umber,Umber,Gold,Gold,Brass,Timber,Gold,Ink},28);
                for(int i=0;i<7;i++)
                {
                    float t=i*2*Mathf.PI/7;
                    Vector3 p=OnRing(t,.086f,.15f);
                    m.Tube(p,p+Vector3.up*.013f,.019f,Gold,8);
                }
            }
            m.ResetPose();
            m.Block(P(0,-.259f,-.103f),P(.63f,.21f,.75f),Timber,.053f);
            for(int s=-1;s<=1;s+=2)
                m.Tube(P(s*.265f,-.245f,-.36f),P(s*.265f,.015f,.18f),.077f,Brass,10);
            m.Pose(Vector3.zero,Quaternion.FromToRotation(Vector3.up,Vector3.forward),Vector3.one);
            m.Turn(new[]{
                Ring(.001f,-.55f),Ring(.094f,-.53f),Ring(.126f,-.47f),Ring(.21f,-.456f),
                Ring(.252f,-.382f),Ring(.24f,-.297f),Ring(.259f,-.279f),Ring(.259f,-.226f),
                Ring(.228f,-.213f),Ring(.196f,.19f),Ring(.212f,.205f),Ring(.211f,.24f),
                Ring(.193f,.252f),Ring(.22f,.62f),Ring(.245f,.67f),Ring(.284f,.704f),
                Ring(.293f,.755f),Ring(.287f,.816f),Ring(.254f,.85f),Ring(.174f,.85f),
                Ring(.154f,.822f),Ring(.142f,.63f),Ring(.001f,.609f)
            },new[]{Gold,Brass,Gold,Navy,Blue,Gold,Gold,Brass,Navy,Brass,Gold,Gold,Blue,
                Jade,Gold,Blue,Jade,Gold,Gold,Brass,Ink,Ink},36);
            for(int i=0;i<16;i++)
            {
                float a=i*Mathf.PI/8;
                m.Quad(OnRing(a-.085f,.739f,.29f),OnRing(a,.704f,.286f),
                    OnRing(a+.085f,.739f,.291f),OnRing(a,.781f,.293f),Ivory);
            }
            m.ResetPose();
        }

        public static void BuildMarble(Transform parent)
        {
            Place(parent,"Frit marble",m=>{
                const int n=24;
                var rings=new Vector2[n+1];
                var colors=new int[n];
                for(int i=0;i<=n;i++)
                {
                    float t=Mathf.PI*i/n;
                    rings[i]=Ring(Mathf.Max(0,.5f*Mathf.Sin(t)),-.5f*Mathf.Cos(t));
                    if(i<n) colors[i]=(i==8 || i==14) ? Gold : (i==9 || i==15) ? Ivory : (i>9 && i<14) ? Blue : Navy;
                }
                m.Turn(rings,colors,32);
            },true);
        }
    }
}
