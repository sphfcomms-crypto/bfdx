Shader "Kilnfall/Harbour Sky"
{
    Properties
    {
        _Horizon ("Horizon", Color) = (1.0,0.84,0.70,1)
        _Zenith ("Zenith", Color) = (0.29,0.67,0.76,1)
    }
    SubShader
    {
        Tags { "Queue"="Background" "RenderType"="Background" "PreviewType"="Skybox" }
        Cull Off ZWrite Off
        Pass
        {
            CGPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            float4 _Zenith, _Horizon;
            struct vertexInput {float4 vertex : POSITION;};
            struct fragmentInput {float4 pos : SV_POSITION; float3 ray : TEXCOORD0;};
            fragmentInput vert(vertexInput v)
            {
                fragmentInput o;
                o.pos = UnityObjectToClipPos(v.vertex);
                o.ray = v.vertex.xyz;
                return o;
            }
            fixed4 frag(fragmentInput i) : SV_Target
            {
                float3 ray = normalize(i.ray);
                float a = smoothstep(-0.10, 0.38, ray.y);
                float3 color = lerp(_Horizon.rgb, _Zenith.rgb, a);
                float sun = dot(ray, normalize(float3(0.47,0.11,1)));
                color += float3(0.12,0.09,0.035)*pow(saturate(sun),24);
                color = lerp(color,float3(1.0,0.94,0.72),smoothstep(0.99855,0.99885,sun));
                return fixed4(color,1);
            }
            ENDCG
        }
    }
}
