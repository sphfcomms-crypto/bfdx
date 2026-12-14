using UnityEngine;
using UnityEngine.UI;

namespace Kilnfall
{
    // Flat screen-print illustrations share one canvas atlas and have no texture dependencies.
    public sealed class KilnPrint : MaskableGraphic
    {
        public enum Motif { Coast, Stage, Star, Jar, Marble, Arrow, Grid, Reset, Back, Lock }
        public Motif motif;
        public StageDefinition stage;
        public Color32 ink = KilnUI.Ink;
        private VertexHelper vertices;
        private Rect bounds;
        private float scale;
        private Vector2 origin;

        protected override void OnPopulateMesh(VertexHelper vh)
        {
            vh.Clear();
            vertices = vh;
            bounds = rectTransform.rect;
            if (bounds.width <= 0 || bounds.height <= 0) return;
            scale = Mathf.Min(bounds.width, bounds.height) / 100f;
            origin = bounds.center - Vector2.one * (scale * 50f);
            if (motif == Motif.Coast) Coast();
            else if (motif == Motif.Stage) Miniature();
            else DrawSymbol();
            vertices = null;
        }

        private Vector2 P(float x, float y) => origin + new Vector2(x, y) * scale;

        private void Poly(Color32 col, params Vector2[] points)
        {
            // Convex polygons are drawn from their perimeter, avoiding texture/atlas seams.
            int first = vertices.currentVertCount;
            foreach (Vector2 p in points) vertices.AddVert(p, col, Vector2.zero);
            for (int i = 1; i + 1 < points.Length; ++i)
                vertices.AddTriangle(first, first + i, first + i + 1);
        }

        private void Box(float x, float y, float w, float h, Color32 col)
        {
            Poly(col, P(x,y), P(x,y+h), P(x+w,y+h), P(x+w,y));
        }

        private void Stroke(float x1, float y1, float x2, float y2, float width, Color32 col)
        {
            Vector2 a = P(x1, y1), b = P(x2, y2);
            Vector2 edge = (b - a).normalized;
            Vector2 n = new Vector2(-edge.y, edge.x) * (width * scale * .5f);
            Poly(col, a-n, a+n, b+n, b-n);
        }

        private void Oval(float x, float y, float w, float h, Color32 col, int steps = 28)
        {
            int center = vertices.currentVertCount;
            vertices.AddVert(P(x,y), col, Vector2.zero);
            for (int i=0; i < steps; ++i)
            {
                float a = i * (Mathf.PI * 2 / steps);
                vertices.AddVert(P(x + Mathf.Cos(a)*w*.5f, y + Mathf.Sin(a)*h*.5f),col,Vector2.zero);
            }
            for (int i=0; i < steps; ++i)
                vertices.AddTriangle(center, center+1+(i+1)%steps, center+1+i);
        }

        private void Vessel(float x,float y,float w,float h,Color32 glaze,Color32 band)
        {
            // Stepped bands define the shoulder, belly and squat foot of a thrown pot.
            float[] ys={0f,.07f,.20f,.44f,.63f,.73f,.81f,.93f};
            float[] radii={.22f,.27f,.38f,.49f,.48f,.40f,.24f,.23f};
            for(int i=0;i<ys.Length-1;i++)
                Poly(glaze, P(x-w*radii[i],y+h*ys[i]),P(x-w*radii[i+1],y+h*ys[i+1]),
                    P(x+w*radii[i+1],y+h*ys[i+1]),P(x+w*radii[i],y+h*ys[i]));
            Box(x-w*.30f,y+h*.91f,w*.60f,h*.074f,glaze);
            Oval(x,y+h*.984f,w*.60f,h*.042f,band);
            Box(x-w*.483f,y+h*.47f,w*.966f,h*.054f,band);
            Box(x-w*.481f,y+h*.61f,w*.962f,h*.022f,band);
            if(w > 16f)
                for(int i=-3;i<=3;i++)
                    Poly(band,P(x+w*i*.108f-w*.032f,y+h*.56f),P(x+w*i*.108f,y+h*.593f),
                         P(x+w*i*.108f+w*.032f,y+h*.56f),P(x+w*i*.108f,y+h*.529f));
        }

        private void Coast()
        {
            // The image is composed in a square that stays centered as the poster changes aspect.
            Color32 sea = new Color32(48,128,130,255), far = new Color32(119,170,158,255);
            Color32 foam = new Color32(183,214,190,255), gold = new Color32(246,190,86,255);
            Color32 shade = new Color32(160,78,54,255);
            float x0 = (bounds.xMin-origin.x)/scale, x1 = (bounds.xMax-origin.x)/scale;
            float y0 = (bounds.yMin-origin.y)/scale, y1 = (bounds.yMax-origin.y)/scale;
            Box(x0,y0,x1-x0,y1-y0,new Color32(214,223,190,255));
            Oval(66,75,26,26,gold,60);
            Poly(far,P(x0,54),P(x0,62),P(14,67),P(30,62),P(41,54));
            Poly(far,P(70,54),P(88,65),P(x1,67),P(x1,54));
            Box(x0,28,x1-x0,26,sea);
            for(int i=0;i<20;i++)
            {
                float x = Mathf.Lerp(x0+1,x1-10,((i*37)%97)/97f), y=32+((i*17)%20);
                Box(x,y,2.4f+(i%4)*1.5f,.36f,foam);
            }
            Box(x0,y0,x1-x0,28-y0,new Color32(228,158,112,255));
            Poly(new Color32(209,132,89,255),P(x0,y0),P(x0,14),P(x1,27),P(x1,y0));
            // A raised workbench and two glazed pieces form the foreground silhouette.
            Poly(shade,P(9,16),P(85,16),P(97,13),P(23,13));
            Box(8,17,72,4,KilnUI.Ink);
            Box(12,13,3.5f,5,KilnUI.Ink);
            Box(73,13,3.5f,5,KilnUI.Ink);
            Vessel(39,21,41,51,KilnUI.Clay,KilnUI.Paper);
            Vessel(65,21,23,26,KilnUI.Ink,gold);
            // Small sea birds are just paired ink strokes.
            Stroke(22,79,24,78,.45f,sea); Stroke(24,78,26,79.2f,.45f,sea);
            Stroke(28,82,29.6f,81,.42f,sea); Stroke(29.6f,81,31.5f,82.3f,.42f,sea);
        }

        private void Miniature()
        {
            if(stage == null || stage.targets == null || stage.targets.Length == 0) return;
            float min=float.MaxValue,max=float.MinValue,top=1;
            foreach(var t in stage.targets)
            {
                float px = t.position.x + .28f*t.position.z;
                min=Mathf.Min(min,px-.5f); max=Mathf.Max(max,px+.5f);
                top=Mathf.Max(top,t.position.y+.5f+.11f*t.position.z);
            }
            float unit = Mathf.Min(bounds.width*.78f/(max-min),bounds.height*.75f/top, bounds.height*.48f);
            scale=unit;
            origin=new Vector2(bounds.center.x-(min+max)*.5f*unit,bounds.yMin+bounds.height*.10f);
            Box(min-.16f,-.05f,max-min+.32f,.07f,KilnUI.Sand);
            // Painter's order puts the far rows behind near rows.
            var order = (TargetPlacement[])stage.targets.Clone();
            System.Array.Sort(order,(a,b)=>b.position.z.CompareTo(a.position.z));
            foreach(var t in order)
            {
                float x=t.position.x+.28f*t.position.z, y=t.position.y-.5f+.11f*t.position.z;
                if(t.kind==TargetKind.Jar)
                    Vessel(x,y,.98f,.99f,KilnUI.Clay,KilnUI.Paper);
                else if(t.kind==TargetKind.Wood)
                {
                    Box(x-.48f,y,.96f,.96f,new Color32(171,108,55,255));
                    Box(x-.39f,y+.08f,.78f,.79f,new Color32(219,163,90,255));
                    Stroke(x-.34f,y+.14f,x+.34f,y+.81f,.075f,new Color32(160,95,51,255));
                }
                else
                {
                    Poly(KilnUI.Teal,P(x-.47f,y+.09f),P(x-.47f,y+.79f),P(x-.27f,y+.94f),
                        P(x+.35f,y+.94f),P(x+.47f,y+.76f),P(x+.46f,y+.06f),P(x+.31f,y),P(x-.30f,y));
                    Stroke(x-.28f,y+.67f,x-.03f,y+.79f,.06f,new Color32(149,181,157,255));
                }
            }
        }

        private void DrawSymbol()
        {
            switch(motif)
            {
                case Motif.Star:
                    for(int i=0;i<10;i++)
                    {
                        float a = (90+i*36)*Mathf.Deg2Rad, b=a+36*Mathf.Deg2Rad;
                        float r1=(i%2==0)?47:21, r2=(i%2==0)?21:47;
                        Poly(ink,P(50,50),P(50+Mathf.Cos(a)*r1,50+Mathf.Sin(a)*r1),P(50+Mathf.Cos(b)*r2,50+Mathf.Sin(b)*r2));
                    }
                    break;
                case Motif.Jar: Vessel(50,5,85,91,ink,KilnUI.Paper); break;
                case Motif.Marble:
                    Oval(50,50,78,78,ink); Oval(39,64,14,11,KilnUI.Paper); break;
                case Motif.Arrow:
                    Stroke(20,50,79,50,8,ink); Stroke(59,73,81,50,8,ink); Stroke(59,27,81,50,8,ink); break;
                case Motif.Back:
                    Stroke(20,50,79,50,8,ink); Stroke(42,73,20,50,8,ink); Stroke(42,27,20,50,8,ink); break;
                case Motif.Grid:
                    for(int i=0;i<4;i++) Box(12+(i%2)*42,12+(i/2)*42,31,31,ink);
                    break;
                case Motif.Reset:
                    for(int i=0;i<22;i++)
                    {
                        float a=(52+i*12)*Mathf.Deg2Rad,b=a+12*Mathf.Deg2Rad;
                        Stroke(50+Mathf.Cos(a)*31,51+Mathf.Sin(a)*31,50+Mathf.Cos(b)*31,51+Mathf.Sin(b)*31,8,ink);
                    }
                    Poly(ink,P(70,86),P(73,57),P(45,68)); break;
                case Motif.Lock:
                    for(int i=0;i<16;i++)
                    {
                        float a=i*Mathf.PI/16,b=(i+1)*Mathf.PI/16;
                        Stroke(50+Mathf.Cos(a)*20,57+Mathf.Sin(a)*26,50+Mathf.Cos(b)*20,57+Mathf.Sin(b)*26,7,ink);
                    }
                    Box(22,18,56,40,ink); break;
            }
        }
    }
}
