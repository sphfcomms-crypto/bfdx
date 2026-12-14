using System;
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace Kilnfall.Editor
{
    public static class BuildKilnfall
    {
        [MenuItem("Kilnfall/Build macOS player")]
        public static void Mac()
        {
            Build(BuildTarget.StandaloneOSX, "macOS/Kilnfall.app");
        }

        [MenuItem("Kilnfall/Build Android APK")]
        public static void Android()
        {
            // These two switches belong to the Editor user's build preferences.
            bool previousAppBundle = EditorUserBuildSettings.buildAppBundle;
            bool previousExport = EditorUserBuildSettings.exportAsGoogleAndroidProject;
            try
            {
                EditorUserBuildSettings.exportAsGoogleAndroidProject = false;
                EditorUserBuildSettings.buildAppBundle = false;
                Build(BuildTarget.Android, "Android/Kilnfall.apk");
            }
            finally
            {
                EditorUserBuildSettings.buildAppBundle = previousAppBundle;
                EditorUserBuildSettings.exportAsGoogleAndroidProject = previousExport;
            }
        }

        [MenuItem("Kilnfall/Build WebGL player")]
        public static void WebGL()
        {
            // Unity generates index.html, the loader and its assets inside this directory.
            Build(BuildTarget.WebGL, "WebGL");
        }

        private static void Build(BuildTarget target, string relativeOutput)
        {
            string root = Path.GetDirectoryName(Application.dataPath);
            string output = Path.Combine(root, "Builds", relativeOutput);
            Directory.CreateDirectory(Path.GetDirectoryName(output));
            var options = new BuildPlayerOptions {
                scenes = new[] { "Assets/Kilnfall/Scenes/Workshop.unity" },
                locationPathName = output,
                target = target,
                options = BuildOptions.None
            };
            BuildReport report = BuildPipeline.BuildPlayer(options);
            if (report.summary.result != BuildResult.Succeeded)
                throw new Exception("Kilnfall " + target + " build ended with " + report.summary.result);
            Debug.Log("Built " + options.locationPathName);
        }
    }
}
