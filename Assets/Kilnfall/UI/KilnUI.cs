using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace Kilnfall
{
    public sealed class KilnUI : MonoBehaviour
    {
        public static readonly Color32 Ink = new Color32(32,57,54,255);
        public static readonly Color32 Paper = new Color32(250,242,219,255);
        public static readonly Color32 Clay = new Color32(185,72,45,255);
        public static readonly Color32 Teal = new Color32(66,104,99,255);
        public static readonly Color32 Sand = new Color32(205,186,151,255);
        static readonly Color32 Cream = new Color32(239,229,202,255);
        static readonly Color32 Gold = new Color32(245,186,80,255);
        static readonly Color32 Muted = new Color32(92,104,90,255);
        static readonly List<RaycastResult> Hits = new List<RaycastResult>();
        static EventSystem pointerSystem;
        static PointerEventData pointerData;
        enum View { None, Home, Gallery, Play, Result }

        Canvas canvas;
        RectTransform safe, sheet;
        Font display, body;
        ProgressDatabase progress;
        Action<int> startStage;
        Action openHome, openGallery;
        Text shotsText, targetsText, hintText;
        RectTransform hintBox;
        ScrollRect gallery;
        readonly Dictionary<string, Texture2D> galleryTextures = new Dictionary<string, Texture2D>();
        float galleryPosition = 1f;
        int stageIndex, shotsLeft, targetsLeft, shotsUsed;
        bool won, saveWarning;
        View view;
        int screenW, screenH;
        Rect previousSafe;
        float W, H;
        bool Narrow => W < 850;

        public void Initialize(ProgressDatabase db, Action<int> startStage, Action openHome, Action openGallery)
        {
            progress = db;
            this.startStage = startStage;
            this.openHome = openHome;
            this.openGallery = openGallery;
            if (canvas != null) return;
            display = Resources.Load<Font>("KilnfallFonts/Display");
            body = Resources.Load<Font>("KilnfallFonts/Body");
            if (!body) body = Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            if (!display) display = body;
            var go = new GameObject("Kilnfall interface",typeof(RectTransform),typeof(Canvas),typeof(GraphicRaycaster));
            go.transform.SetParent(transform,false);
            canvas = go.GetComponent<Canvas>();
            canvas.renderMode = RenderMode.ScreenSpaceOverlay;
            canvas.sortingOrder = 50;
            safe = RectNode((RectTransform)go.transform,"Safe area");
            if (!EventSystem.current)
            {
                var events = new GameObject("UI events",typeof(EventSystem),typeof(StandaloneInputModule));
                events.transform.SetParent(transform,false);
            }
            LayoutScreen();
        }

        // Raycast the current pointer position even if the EventSystem updates later this frame.
        public static bool PointerOverUI(int fingerId = -1)
        {
            var system = EventSystem.current;
            if (!system) return false;
            Vector2 point = Input.mousePosition;
            if (fingerId >= 0)
                for (int i=0;i<Input.touchCount;i++)
                    if (Input.GetTouch(i).fingerId == fingerId) { point=Input.GetTouch(i).position; break; }
            if (pointerSystem != system || pointerData == null)
            {
                pointerSystem = system;
                pointerData = new PointerEventData(system);
            }
            pointerData.Reset();
            pointerData.position = point;
            pointerData.pointerId = fingerId;
            Hits.Clear();
            system.RaycastAll(pointerData,Hits);
            for(int i=0;i<Hits.Count;i++)
                if(Hits[i].module is GraphicRaycaster) return true;
            return false;
        }

        void LayoutScreen()
        {
            screenW=Mathf.Max(1,Screen.width); screenH=Mathf.Max(1,Screen.height);
            previousSafe=Screen.safeArea;
            Rect area=previousSafe;
            if(area.width<=0 || area.height<=0) area=new Rect(0,0,screenW,screenH);
            bool portrait=area.height>area.width;
            canvas.scaleFactor=Mathf.Max(.01f,Mathf.Min(area.width/(portrait?580f:1120f),area.height/(portrait?850f:650f)));
            safe.anchorMin=new Vector2(area.xMin/screenW,area.yMin/screenH);
            safe.anchorMax=new Vector2(area.xMax/screenW,area.yMax/screenH);
            safe.offsetMin=Vector2.zero; safe.offsetMax=Vector2.zero;
            W=area.width/canvas.scaleFactor; H=area.height/canvas.scaleFactor;
        }

        void Update()
        {
            if(!canvas || (screenW==Screen.width && screenH==Screen.height && previousSafe==Screen.safeArea)) return;
            CaptureGallery();
            LayoutScreen(); Draw();
        }

        public void ShowHome() { Switch(View.Home); }
        public void ShowGallery() { Switch(View.Gallery); }
        public void ShowHud(int index,int shotsLeft,int targetsLeft)
        {
            stageIndex=index; this.shotsLeft=shotsLeft; this.targetsLeft=targetsLeft; Switch(View.Play);
        }
        public void UpdateHud(int shotsLeft,int targetsLeft)
        {
            this.shotsLeft=shotsLeft; this.targetsLeft=targetsLeft;
            if(view!=View.Play) return;
            if(shotsText) shotsText.text=shotsLeft.ToString();
            if(targetsText) targetsText.text=targetsLeft.ToString();
            if(hintBox)
            {
                bool settling=shotsLeft==0 && targetsLeft>0;
                bool tutorial=stageIndex==0 && progress.BestShots(0)==0 && targetsLeft>0;
                hintBox.gameObject.SetActive(settling || tutorial);
                hintText.text=settling?"Waiting for the stack to settle":"Hold to aim, release to fire";
            }
        }
        public void ShowResult(int index,bool won,int shotsUsed)
        {
            stageIndex=index; this.won=won; this.shotsUsed=shotsUsed; saveWarning=false; Switch(View.Result);
        }

        public void ShowSaveWarning()
        {
            if(view!=View.Result || saveWarning) return;
            saveWarning=true;
            Draw();
        }

        void CaptureGallery()
        {
            if(view==View.Gallery && gallery) galleryPosition=gallery.verticalNormalizedPosition;
        }
        void Switch(View next)
        {
            CaptureGallery(); view=next; Draw();
        }
        void Draw()
        {
            if(!canvas || view==View.None) return;
            if(sheet) { sheet.gameObject.SetActive(false); Destroy(sheet.gameObject); }
            gallery=null;
            sheet=RectNode(safe,view.ToString());
            Stretch(sheet);
            switch(view)
            {
                case View.Home: Home(); break;
                case View.Gallery: Gallery(); break;
                case View.Play: Hud(); break;
                case View.Result: Result(); break;
            }
        }

        static RectTransform RectNode(RectTransform parent,string name)
        {
            var node=new GameObject(name,typeof(RectTransform));
            var r=(RectTransform)node.transform;
            r.SetParent(parent,false); return r;
        }
        static void Stretch(RectTransform r)
        {
            r.anchorMin=Vector2.zero; r.anchorMax=Vector2.one;
            r.offsetMin=Vector2.zero; r.offsetMax=Vector2.zero;
        }
        static void Place(RectTransform r,float x,float y,float w,float h)
        {
            r.anchorMin=r.anchorMax=r.pivot=new Vector2(0,1);
            r.anchoredPosition=new Vector2(x,-y); r.sizeDelta=new Vector2(w,h);
        }
        static Image Panel(RectTransform parent,string name,float x,float y,float w,float h,Color32 col,bool raycast=false)
        {
            RectTransform r=RectNode(parent,name);
            Place(r,x,y,w,h);
            var image=r.gameObject.AddComponent<Image>(); image.color=col; image.raycastTarget=raycast;
            return image;
        }
        Text Label(RectTransform parent,string value,float x,float y,float w,float h,int size,Color32 col,
            bool heading=false,TextAnchor align=TextAnchor.MiddleLeft)
        {
            var r=RectNode(parent,value); Place(r,x,y,w,h);
            var t=r.gameObject.AddComponent<Text>(); t.raycastTarget=false;
            t.font=heading?display:body; t.fontSize=size; t.color=col; t.text=value;
            t.alignment=align; t.supportRichText=false; t.horizontalOverflow=HorizontalWrapMode.Wrap;
            t.verticalOverflow=VerticalWrapMode.Truncate;
            t.resizeTextForBestFit=true; t.resizeTextMinSize=Mathf.Max(11,Mathf.FloorToInt(size*.70f)); t.resizeTextMaxSize=size;
            return t;
        }
        static KilnPrint Print(RectTransform parent,KilnPrint.Motif type,float x,float y,float w,float h,Color32 col,StageDefinition stage=null)
        {
            var r=RectNode(parent,type.ToString()); Place(r,x,y,w,h);
            var p=r.gameObject.AddComponent<KilnPrint>(); p.raycastTarget=false; p.motif=type; p.ink=col; p.stage=stage;
            p.SetVerticesDirty(); return p;
        }
        static void Clickable(Image image,Action call)
        {
            image.raycastTarget=true;
            var b=image.gameObject.AddComponent<Button>();
            b.targetGraphic=image;
            var c=b.colors;
            c.highlightedColor=new Color(1,.94f,.80f); c.pressedColor=new Color(.86f,.76f,.65f);
            c.selectedColor=Color.white; c.fadeDuration=.09f; b.colors=c;
            b.onClick.AddListener(()=>call());
        }
        void Button(RectTransform parent,string caption,float x,float y,float w,float h,bool primary,
            Action call,KilnPrint.Motif icon=KilnPrint.Motif.Arrow)
        {
            var bg=Panel(parent,caption,x,y,w,h,primary?Clay:Cream,true);
            Clickable(bg,call);
            var fg=primary?Paper:Ink;
            float s=Mathf.Min(28,h*.50f);
            Print(bg.rectTransform,icon,w-s-14,(h-s)*.5f,s,s,fg);
            Label(bg.rectTransform,caption,14,0,w-s-32,h,23,fg,true);
        }
        void Stars(RectTransform parent,int filled,float x,float y,float size)
        {
            for(int i=0;i<3;i++) Print(parent,KilnPrint.Motif.Star,x+i*(size+3),y,size,size,i<filled?Clay:Sand);
        }
        int Cleared()
        {
            int count=0;
            for(int i=0;i<Campaign.Stages.Length;i++) if(progress.BestShots(i)>0) count++;
            return count;
        }
        int ResumeIndex()
        {
            for(int i=0;i<Campaign.Stages.Length;i++)
                if(progress.IsUnlocked(i) && progress.BestShots(i)==0) return i;
            return 0;
        }

        void Home()
        {
            Panel(sheet,"Paper",0,0,W,H,Paper,true);
            int next=ResumeIndex(); int cleared=Cleared();
            float m=Narrow?24:36;
            float head=62;
            Label(sheet,"THE WORKSHOP",m,7,W*.45f,44,20,Ink,true);
            Label(sheet,$"{cleared} / {Campaign.Stages.Length} stages cleared",W*.45f,7,W*.55f-m,44,17,Muted,false,TextAnchor.MiddleRight);
            Panel(sheet,"Rule",m,head-4,W-2*m,2,Ink);
            float artX=Narrow?m:W*.47f, artY=Narrow?head+14:head+22;
            float artW=W-artX-m, artH=Narrow?Mathf.Min(H*.55f,650,H-artY-365):H-artY-m;
            var poster=Panel(sheet,"Workshop print",artX,artY,artW,artH,Ink);
            Print(poster.rectTransform,KilnPrint.Motif.Coast,4,4,artW-8,artH-8,Ink);
            float textW=Narrow?W-2*m:artX-2*m;
            float titleH=Narrow?106:130;
            float block=Narrow?318:355;
            float top=Narrow?Mathf.Max(artY+artH+15,(artY+artH+H-block)*.5f):Mathf.Max(head+26,(H+head-block)*.5f);
            Label(sheet,"KILNFALL",m,top,textW,titleH,Narrow?102:115,Ink,true);
            Label(sheet,"Aim a marble. Bring down the stack.",m,top+titleH+2,textW,45,26,Ink);
            Label(sheet,$"Stage {next+1:00}   /   {Campaign.Stages[next].title}",m,top+titleH+53,textW,33,18,Muted);
            float btnW=Narrow?textW:Mathf.Min(textW,360);
            Button(sheet,cleared==0?"Start playing":cleared==Campaign.Stages.Length?"Replay campaign":"Continue playing",
                m,top+titleH+96,btnW,56,true,()=>startStage(next));
            Button(sheet,"Stage gallery",m,top+titleH+162,btnW,50,false,openGallery,KilnPrint.Motif.Grid);
        }

        void Gallery()
        {
            Panel(sheet,"Paper",0,0,W,H,Paper,true);
            float m=Narrow?20:36;
            Button(sheet,"Home",m,18,118,46,false,openHome,KilnPrint.Motif.Back);
            Label(sheet,$"{progress.TotalStars} / {Campaign.Stages.Length*3} stars",W-m-230,15,230,47,20,Muted,false,TextAnchor.MiddleRight);
            Label(sheet,"Stage gallery",m,70,W-2*m,78,64,Ink,true);
            Panel(sheet,"Rule",m,150,W-m*2,2,Ink);
            var viewRect=RectNode(sheet,"Scrollable stages"); Place(viewRect,m,169,W-2*m,H-179);
            gallery=viewRect.gameObject.AddComponent<ScrollRect>();
            gallery.horizontal=false; gallery.vertical=true; gallery.scrollSensitivity=36; gallery.movementType=ScrollRect.MovementType.Clamped;
            var vp=RectNode(viewRect,"Viewport"); Stretch(vp);
            var surface=vp.gameObject.AddComponent<Image>(); surface.color=Paper;
            vp.gameObject.AddComponent<RectMask2D>(); gallery.viewport=vp;
            var content=RectNode(vp,"All stages"); gallery.content=content;
            float width=W-m*2, gutter=14;
            int cols=Narrow?2:Mathf.Clamp(Mathf.FloorToInt(width/310),3,5);
            float cardW=(width-(cols-1)*gutter)/cols;
            float cardH=(cardW-4)*9f/16f+98;
            int rows=(Campaign.Stages.Length+cols-1)/cols;
            Place(content,0,0,width,rows*(cardH+gutter)+2);
            for(int i=0;i<Campaign.Stages.Length;i++)
                GalleryCard(content,i,(i%cols)*(cardW+gutter),(i/cols)*(cardH+gutter),cardW,cardH);
            Canvas.ForceUpdateCanvases();
            gallery.verticalNormalizedPosition=galleryPosition;
        }

        void GalleryCard(RectTransform parent,int i,float x,float y,float w,float h)
        {
            var stage=Campaign.Stages[i]; bool unlocked=progress.IsUnlocked(i);
            Color32 cardInk=unlocked?Ink:Muted;
            var bg=Panel(parent,stage.title,x,y,w,h,unlocked?Ink:Sand);
            var inner=Panel(bg.rectTransform,"Card",2,2,w-4,h-4,unlocked?Paper:Cream);
            var r=inner.rectTransform; w-=4; h-=4;
            Color32 tint=i%3==0?new Color32(226,218,184,255):i%3==1?new Color32(217,224,194,255):new Color32(238,206,176,255);
            float previewHeight=w*9f/16f;
            Panel(r,"Preview field",0,0,w,previewHeight,unlocked?tint:Cream);
            DrawStagePreview(r,stage,w,previewHeight);
            var number=Panel(r,"Stage number",8,8,31,25,unlocked?Ink:Muted);
            Label(number.rectTransform,(i+1).ToString("00"),0,-1,31,25,17,Paper,true,TextAnchor.MiddleCenter);
            if(!unlocked)
            {
                var badge=Panel(r,"Locked stage",w-34,8,26,25,Cream);
                Print(badge.rectTransform,KilnPrint.Motif.Lock,2,1,22,22,Muted);
            }
            Label(r,stage.title,12,previewHeight+1,w-24,40,31,cardInk,true);
            Label(r,stage.region,13,previewHeight+41,w-26,22,16,Muted);
            Stars(r,progress.Stars(i),12,h-24,16);
            int best=progress.BestShots(i);
            string info=!unlocked?"Locked":best>0?$"Best  {best}":"Play";
            Label(r,info,w-106,h-33,92,29,16,cardInk,false,TextAnchor.MiddleRight);
            if(unlocked) Clickable(inner,()=>startStage(i));
        }

        void DrawStagePreview(RectTransform parent, StageDefinition stage, float width, float height)
        {
            if (!galleryTextures.TryGetValue(stage.id, out Texture2D texture))
            {
                texture = Resources.Load<Texture2D>("KilnfallGallery/" + stage.id);
                galleryTextures.Add(stage.id, texture);
            }
            if (!texture)
            {
                Print(parent, KilnPrint.Motif.Stage, 18, 8, width-36, height-16, Ink, stage);
                return;
            }

            float scale = Mathf.Min(width/texture.width, height/texture.height);
            float imageWidth = texture.width*scale;
            float imageHeight = texture.height*scale;
            RectTransform frame = RectNode(parent, stage.title + " render");
            Place(frame, (width-imageWidth)*.5f, (height-imageHeight)*.5f, imageWidth, imageHeight);
            var image = frame.gameObject.AddComponent<RawImage>();
            image.texture = texture;
            image.raycastTarget = false;
        }

        void Hud()
        {
            float m=Narrow?14:22;
            var stage=Campaign.Stages[stageIndex];
            float nameW=Narrow?216:302;
            var title=Panel(sheet,"Current stage",m,m,nameW,72,Paper);
            Panel(title.rectTransform,"Binding",0,0,5,72,Clay);
            Label(title.rectTransform,$"STAGE  {stageIndex+1:00}  /  {Campaign.Stages.Length:00}",15,7,nameW-24,19,15,Muted,true);
            Label(title.rectTransform,stage.title,14,23,nameW-24,42,34,Ink,true);
            float meterW=Narrow?118:147;
            float meterX=W-m-2*meterW-4;
            shotsText=Counter(meterX,m,meterW,"Marbles",KilnPrint.Motif.Marble);
            targetsText=Counter(meterX+meterW+4,m,meterW,"Targets",KilnPrint.Motif.Jar);
            float width=Mathf.Min(W-300,320);
            hintBox=Panel(sheet,"Shot status",(W-width)*.5f,H-m-46,width,46,new Color32(32,57,54,221)).rectTransform;
            hintText=Label(hintBox,"Aim instruction",5,0,width-10,46,19,Paper,false,TextAnchor.MiddleCenter);
            UpdateHud(shotsLeft,targetsLeft);
            Button(sheet,"Gallery",m,H-m-46,125,46,false,openGallery,KilnPrint.Motif.Grid);
            Button(sheet,"Retry",W-m-112,H-m-46,112,46,false,()=>startStage(stageIndex),KilnPrint.Motif.Reset);
        }
        Text Counter(float x,float y,float w,string title,KilnPrint.Motif icon)
        {
            var box=Panel(sheet,title,x,y,w,72,Ink).rectTransform;
            Print(box,icon,9,22,28,28,Gold);
            Label(box,title,44,7,w-50,22,15,Paper);
            return Label(box,"0",43,23,w-49,44,38,Paper,true);
        }

        void Result()
        {
            Panel(sheet,"Scrim",0,0,W,H,new Color32(23,40,37,165),true);
            float w=Mathf.Min(W-44,480),h=won?390:320;
            var r=Panel(sheet,"Result",(W-w)*.5f,(H-h)*.5f,w,h,Paper,true).rectTransform;
            Panel(r,"Binding",0,0,w,8,won?Teal:Clay);
            float m=28;
            Label(r,$"STAGE {stageIndex+1:00}   /   {Campaign.Stages[stageIndex].title}",m,20,w-2*m,30,19,Muted,true);
            Label(r,won?"Kiln cleared!":"Out of marbles",m,52,w-2*m,76,60,Ink,true);
            string summary=won?$"{shotsUsed} {(shotsUsed==1?"shot":"shots")} used   /   Par {Campaign.Stages[stageIndex].par}":
                $"{targetsLeft} {(targetsLeft==1?"target left":"targets left")} on the workbench";
            Label(r,summary,m,125,w-2*m,36,22,Ink);
            if(won)
            {
                int par=Campaign.Stages[stageIndex].par;
                Stars(r,shotsUsed<=par?3:shotsUsed==par+1?2:1,m,169,37);
            }
            float by=h-161;
            if(won && stageIndex+1 < Campaign.Stages.Length)
                Button(r,"Next stage",m,by,w-2*m,54,true,()=>startStage(stageIndex+1));
            else if(won)
                Button(r,"Back to gallery",m,by,w-2*m,54,true,openGallery,KilnPrint.Motif.Grid);
            else Button(r,"Try again",m,by,w-2*m,54,true,()=>startStage(stageIndex),KilnPrint.Motif.Reset);
            float secondY=by+65;
            if(won)
            {
                float bw=(w-2*m-10)*.5f;
                Button(r,"Replay",m,secondY,bw,48,false,()=>startStage(stageIndex),KilnPrint.Motif.Reset);
                bool final=stageIndex+1==Campaign.Stages.Length;
                Button(r,final?"Home":"Gallery",m+bw+10,secondY,bw,48,false,final?openHome:openGallery,final?KilnPrint.Motif.Back:KilnPrint.Motif.Grid);
            }
            else Button(r,"Stage gallery",m,secondY,w-2*m,48,false,openGallery,KilnPrint.Motif.Grid);
            if(saveWarning) Label(r,"Couldn’t save to disk. Progress is kept for this session.",m,h-46,w-2*m,40,16,Clay);
        }
    }
}
