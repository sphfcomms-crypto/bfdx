Shader "Kilnfall/Workshop Glaze"
{
    Properties
    {
        _Smoothness ("Glaze", Range(0,1)) = 0.22
    }
    SubShader
    {
        Tags { "RenderType"="Opaque" }
        CGPROGRAM
        #pragma surface surf Standard addshadow fullforwardshadows
        #pragma target 3.0
        #include "UnityCG.cginc"

        struct Input
        {
            float4 color : COLOR;
            float3 worldPos;
        };

        half _Smoothness;

        void surf(Input v, inout SurfaceOutputStandard o)
        {
            half3 pigment = v.color.rgb;
            #ifndef UNITY_COLORSPACE_GAMMA
                pigment = GammaToLinearSpace(pigment);
            #endif
            // Broad, low-contrast brush marks keep flat surfaces from looking plastic.
            float3 p = v.worldPos;
            half variation = 1.0 + 0.012 * sin(p.x*11.0+p.z*6.0+sin(p.y*9.0))
                                  + 0.009 * sin(p.y*21.0+p.z*13.0);
            o.Albedo = pigment * variation;
            o.Smoothness = _Smoothness;
            o.Metallic = 0;
            o.Alpha = 1;
        }
        ENDCG
    }
    Fallback "Diffuse"
}
