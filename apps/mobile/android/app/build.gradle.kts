import java.io.FileInputStream
import java.util.Base64
import java.util.Properties

plugins {
    id("com.android.application")
    id("kotlin-android")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
}

// Play 릴리스 서명: android/key.properties + storeFile (app 기준 상대 경로). 없으면 debug 서명.
// @history 2026-04-01: key.properties 연동

val keystorePropertiesFile = rootProject.file("key.properties")
val keystoreProperties = Properties()
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(FileInputStream(keystorePropertiesFile))
}

/**
 * Flutter `--dart-define` 값을 Gradle 단계에서 읽어 Android Manifest placeholder에 전달합니다.
 *
 * @history
 * - 2026-04-29: `KAKAO_NATIVE_APP_KEY`를 파싱해 카카오 OAuth 콜백 스킴(`kakao<app_key>`) 자동 주입
 */
fun readDartDefine(name: String): String {
    val encoded = (project.findProperty("dart-defines") as String?)
        ?.split(",")
        ?.mapNotNull { item ->
            runCatching { String(Base64.getDecoder().decode(item)) }.getOrNull()
        }
        ?: emptyList()
    return encoded.firstOrNull { it.startsWith("$name=") }
        ?.substringAfter("=")
        ?.trim()
        .orEmpty()
}

val kakaoNativeAppKey = readDartDefine("KAKAO_NATIVE_APP_KEY")

android {
    // Dart 패키지명 `seogadam_mobile`과 정렬(앱 표시명은 strings.xml `서가담`).
    // @history
    // - 2026-04-12: `applicationId` → `app.bookfolio.seogadam` (Play Console 등록 패키지명 정렬)
    // - 2026-04-12: `namespace` `app.seogadam.mobile` — 기존 `com.example.bookfolio_mobile` 대체
    namespace = "app.seogadam.mobile"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = JavaVersion.VERSION_17.toString()
    }

    defaultConfig {
        // Play Console 앱 패키지명과 동일해야 스토어 업로드·앱 업데이트가 매칭됨.
        applicationId = "app.bookfolio.seogadam"
        manifestPlaceholders["appAuthRedirectScheme"] = "app.bookfolio.seogadam"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
        manifestPlaceholders["kakaoScheme"] =
            if (kakaoNativeAppKey.isNotEmpty()) "kakao$kakaoNativeAppKey" else "kakao"
    }

    signingConfigs {
        if (keystorePropertiesFile.exists()) {
            create("release") {
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
                storePassword = keystoreProperties.getProperty("storePassword")
                storeFile = file(keystoreProperties.getProperty("storeFile")!!)
            }
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.getByName(
                if (keystorePropertiesFile.exists()) "release" else "debug",
            )
        }
    }
}

flutter {
    source = "../.."
}

/**
 * ML Kit: `google_mlkit_text_recognition`은 일부 스크립트 팩을 compileOnly로 두어,
 * 앱 쪽에서 implementation으로 넣지 않으면 R8이 Missing class로 릴리스 빌드를 실패시킬 수 있음.
 *
 * @history
 * - 2026-03-27: chinese/devanagari/japanese implementation 추가 (minifyReleaseWithR8)
 */
dependencies {
    implementation("com.google.mlkit:text-recognition-chinese:16.0.1")
    implementation("com.google.mlkit:text-recognition-devanagari:16.0.1")
    implementation("com.google.mlkit:text-recognition-japanese:16.0.1")
    implementation("com.google.mlkit:text-recognition-korean:16.0.1")
}
