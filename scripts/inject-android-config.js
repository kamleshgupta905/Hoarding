import fs from 'fs';
import path from 'path';

try {
  const pkgPath = path.resolve('package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const baseVersion = pkg.version || '1.8.50';
  const run = Number(process.env.GITHUB_RUN_NUMBER) || 0;
  const version = run ? `${baseVersion}-staff.${run}` : baseVersion;
  const parts = baseVersion.split('.').map(n => parseInt(n, 10) || 0);
  const versionCode = run ? 100000 + run : (parts[0] || 1) * 10000 + (parts[1] || 0) * 100 + (parts[2] || 0);

  // 1. Update android/app/build.gradle with exact versionName and versionCode
  const gradlePath = path.resolve('android/app/build.gradle');
  if (fs.existsSync(gradlePath)) {
    let gradle = fs.readFileSync(gradlePath, 'utf8');
    gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${versionCode}`);
    gradle = gradle.replace(/versionName\s+["'][^"']+["']/, `versionName "${version}"`);
    fs.writeFileSync(gradlePath, gradle, 'utf8');
    console.log(`✅ [Android Config] Updated build.gradle to versionName: "${version}" (versionCode: ${versionCode})`);
  } else {
    console.warn('⚠️ [Android Config] android/app/build.gradle not found, skipping gradle injection.');
  }

  // 2. Update AndroidManifest.xml permissions and deep linking
  const manifestPath = path.resolve('android/app/src/main/AndroidManifest.xml');
  if (fs.existsSync(manifestPath)) {
    let manifest = fs.readFileSync(manifestPath, 'utf8');
    
    const permissions = [
      '    <uses-permission android:name="android.permission.INTERNET" />',
      '    <uses-permission android:name="android.permission.CAMERA" />',
      '    <uses-permission android:name="android.permission.ACCESS_FINE_LOCATION" />',
      '    <uses-permission android:name="android.permission.ACCESS_COARSE_LOCATION" />',
      '    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />',
      '    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />',
      '    <uses-feature android:name="android.hardware.camera" android:required="false" />',
      '    <uses-feature android:name="android.hardware.location.gps" android:required="false" />',
      '    <uses-feature android:name="android.hardware.sensor.compass" android:required="false" />',
      '    <uses-feature android:name="android.hardware.sensor.gyroscope" android:required="false" />'
    ].join('\n');

    if (!manifest.includes('android.permission.CAMERA')) {
      manifest = manifest.replace('<application', `${permissions}\n    <application`);
    }

    const deepLinkFilter = [
      '            <intent-filter android:autoVerify="true">',
      '                <action android:name="android.intent.action.VIEW" />',
      '                <category android:name="android.intent.category.DEFAULT" />',
      '                <category android:name="android.intent.category.BROWSABLE" />',
      '                <data android:scheme="https" android:host="hoarding-hd9a.vercel.app" android:pathPrefix="/staff" />',
      '            </intent-filter>'
    ].join('\n');

    if (!manifest.includes('android:pathPrefix="/staff"') && manifest.includes('</activity>')) {
      manifest = manifest.replace('</activity>', `${deepLinkFilter}\n        </activity>`);
    }

    fs.writeFileSync(manifestPath, manifest, 'utf8');
    console.log('✅ [Android Config] Injected camera, GPS permissions and /staff deep link intent into AndroidManifest.xml');
  } else {
    console.warn('⚠️ [Android Config] AndroidManifest.xml not found, skipping manifest injection.');
  }

  // 3. Inject runtime Camera & Location permission request into MainActivity.java so Android 6+ prompts on launch
  const mainActivityCandidates = [
    path.resolve('android/app/src/main/java/com/heeraadvertising/staff/MainActivity.java'),
    path.resolve('android/app/src/main/java/com/getcapacitor/myapp/MainActivity.java')
  ];
  for (const actPath of mainActivityCandidates) {
    if (fs.existsSync(actPath)) {
      let javaCode = fs.readFileSync(actPath, 'utf8');
      if (!javaCode.includes('requestPermissions')) {
        const pkgMatch = javaCode.match(/package\s+([^;]+);/);
        const pkgName = pkgMatch ? pkgMatch[1].trim() : 'com.heeraadvertising.staff';
        javaCode = `package ${pkgName};

import android.Manifest;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            String[] perms = new String[] {
                Manifest.permission.CAMERA,
                Manifest.permission.ACCESS_FINE_LOCATION,
                Manifest.permission.ACCESS_COARSE_LOCATION
            };
            List<String> needed = new ArrayList<>();
            for (String p : perms) {
                if (ContextCompat.checkSelfPermission(this, p) != PackageManager.PERMISSION_GRANTED) {
                    needed.add(p);
                }
            }
            if (!needed.isEmpty()) {
                ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), 1001);
            }
        }
    }
}
`;
        fs.writeFileSync(actPath, javaCode, 'utf8');
        console.log(`✅ [Android Config] Injected runtime Camera & Location permission request into ${actPath}`);
      }
    }
  }
} catch (err) {
  console.error('❌ [Android Config] Error injecting Android configuration:', err);
  process.exit(1);
}
