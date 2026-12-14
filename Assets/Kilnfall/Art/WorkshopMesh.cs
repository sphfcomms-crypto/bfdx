using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Rendering;

namespace Kilnfall
{
    // Solids are joined into a single indexed mesh per prop (one material / draw).
    internal sealed class WorkshopMesh
    {
        readonly List<Vector3> positions = new List<Vector3>();
        readonly List<Vector3> normals = new List<Vector3>();
        readonly List<Color32> pigments = new List<Color32>();
        readonly List<int> indices = new List<int>();
        Matrix4x4 pose = Matrix4x4.identity;
        Matrix4x4 normalMatrix = Matrix4x4.identity;

        public void Pose(Vector3 position, Quaternion rotation, Vector3 scale)
        {
            pose = Matrix4x4.TRS(position, rotation, scale);
            normalMatrix = pose.inverse.transpose;
        }

        public void ResetPose()
        {
            pose = normalMatrix = Matrix4x4.identity;
        }

        static Color32 Pigment(int rgb)
        {
            return new Color32((byte)(rgb >> 16), (byte)(rgb >> 8), (byte)rgb, 255);
        }

        int Vertex(Vector3 point, Vector3 normal, Color32 color)
        {
            int index = positions.Count;
            positions.Add(pose.MultiplyPoint3x4(point));
            normals.Add(normalMatrix.MultiplyVector(normal).normalized);
            pigments.Add(color);
            return index;
        }

        public void Triangle(Vector3 a, Vector3 b, Vector3 c, int color)
        {
            var n = Vector3.Cross(b - a, c - a).normalized;
            var tint = Pigment(color);
            int i = Vertex(a, n, tint);
            Vertex(b, n, tint);
            Vertex(c, n, tint);
            indices.Add(i); indices.Add(i + 1); indices.Add(i + 2);
        }

        public void Quad(Vector3 a, Vector3 b, Vector3 c, Vector3 d, int color)
        {
            var n = Vector3.Cross(b - a, c - a).normalized;
            Patch(a, b, c, d, n, n, n, n, color);
        }

        void Patch(Vector3 a, Vector3 b, Vector3 c, Vector3 d,
                   Vector3 n0, Vector3 n1, Vector3 n2, Vector3 n3, int color)
        {
            var tint = Pigment(color);
            int i = Vertex(a, n0, tint);
            Vertex(b, n1, tint); Vertex(c, n2, tint); Vertex(d, n3, tint);
            indices.Add(i); indices.Add(i + 1); indices.Add(i + 2);
            indices.Add(i); indices.Add(i + 2); indices.Add(i + 3);
        }

        public void Block(Vector3 center, Vector3 size, int color, float bevel = 0)
        {
            var h = size * .5f;
            bevel = Mathf.Clamp(bevel, 0, Mathf.Min(h.x, h.y, h.z) * .85f);
            if (bevel < .0001f)
            {
                for (int axis = 0; axis < 3; axis++)
                {
                    int u = (axis + 1) % 3, v = (axis + 2) % 3;
                    Vector3 alongU = Vector3.zero, alongV = Vector3.zero;
                    alongU[u] = h[u]; alongV[v] = h[v];
                    foreach (int sign in new[] { -1, 1 })
                    {
                        Vector3 mid = center; mid[axis] += h[axis] * sign;
                        Vector3 x = alongU * sign;
                        Quad(mid - x - alongV, mid + x - alongV, mid + x + alongV, mid - x + alongV, color);
                    }
                }
                return;
            }

            // Cut every edge, including the eight small corner faces.
            var inner = h - Vector3.one * bevel;
            for (int a = 0; a < 3; a++)
            {
                int b = (a + 1) % 3, c = (a + 2) % 3;
                for (int s = -1; s <= 1; s += 2)
                {
                    Vector3 mid = center; mid[a] += h[a] * s;
                    Vector3 u = Vector3.zero, v = Vector3.zero;
                    u[b] = inner[b] * s; v[c] = inner[c];
                    Quad(mid-u-v,mid+u-v,mid+u+v,mid-u+v,color);
                    for (int t = -1; t <= 1; t += 2)
                    {
                        Vector3 p = center, q = center, end = Vector3.zero;
                        p[a] += s*h[a]; p[b] += t*inner[b];
                        q[a] += s*inner[a]; q[b] += t*h[b];
                        end[c] = s*t*inner[c];
                        Quad(p-end,q-end,q+end,p+end,color);
                    }
                }
            }
            for (int x = -1; x <= 1; x+=2)
            for (int y = -1; y <= 1; y+=2)
            for (int z = -1; z <= 1; z+=2)
            {
                Vector3 p = center + Vector3.Scale(inner, new Vector3(x,y,z));
                var a = p + Vector3.right * (x*bevel);
                var b = p + Vector3.up * (y*bevel);
                var c = p + Vector3.forward * (z*bevel);
                if (x*y*z > 0) Triangle(a,b,c,color); else Triangle(a,c,b,color);
            }
        }

        // Each profile point stores radius and height. Adjacent bands share lighting
        // normals when smooth=true; a color per interval makes painted rings exact.
        public void Turn(Vector2[] profile, int[] colors, int sides, bool smooth = true)
        {
            for (int j=0; j<profile.Length-1; j++)
            {
                Vector2 a = profile[j], b = profile[j+1];
                Vector2 slope = (b-a).normalized;
                var slope0 = slope;
                var slope1 = slope;
                if (smooth && j>0) slope0 = (slope+(a-profile[j-1]).normalized).normalized;
                if (smooth && j+2<profile.Length) slope1 = (slope+(profile[j+2]-b).normalized).normalized;
                int color = colors[Mathf.Min(j,colors.Length-1)];
                for (int i=0; i<sides; i++)
                {
                    float t = i*Mathf.PI*2/sides, u = (i+1)*Mathf.PI*2/sides;
                    var p = new Vector3(Mathf.Sin(t),0,Mathf.Cos(t));
                    var q = new Vector3(Mathf.Sin(u),0,Mathf.Cos(u));
                    var n = smooth ? p : (p+q).normalized;
                    var m = smooth ? q : n;
                    Patch(p*a.x+Vector3.up*a.y,q*a.x+Vector3.up*a.y,q*b.x+Vector3.up*b.y,p*b.x+Vector3.up*b.y,
                        n*slope0.y-Vector3.up*slope0.x,m*slope0.y-Vector3.up*slope0.x,
                        m*slope1.y-Vector3.up*slope1.x,n*slope1.y-Vector3.up*slope1.x,color);
                }
            }
        }

        public void Tube(Vector3 a, Vector3 b, float radius, int color, int sides=8)
        {
            var axis = (b-a).normalized;
            var side = Vector3.Cross(axis, Mathf.Abs(axis.y) < .9f ? Vector3.up : Vector3.forward).normalized;
            var up = Vector3.Cross(axis,side);
            for (int i=0; i<sides; i++)
            {
                float t=i*2*Mathf.PI/sides, u=(i+1)*2*Mathf.PI/sides;
                var n=(side*Mathf.Cos(t)+up*Mathf.Sin(t))*radius;
                var m=(side*Mathf.Cos(u)+up*Mathf.Sin(u))*radius;
                Quad(a+n,a+m,b+m,b+n,color);
                Triangle(a,a+m,a+n,color);
                Triangle(b,b+n,b+m,color);
            }
        }

        public Mesh Finish(string name)
        {
            var mesh = new Mesh {name=name};
            if (positions.Count > 65535) mesh.indexFormat=IndexFormat.UInt32;
            mesh.SetVertices(positions);
            mesh.SetNormals(normals);
            mesh.SetColors(pigments);
            mesh.SetTriangles(indices,0);
            mesh.RecalculateBounds();
            mesh.UploadMeshData(true);
            return mesh;
        }
    }
}
