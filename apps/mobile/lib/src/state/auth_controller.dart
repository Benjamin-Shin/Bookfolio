import 'dart:async';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter_appauth/flutter_appauth.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import 'package:url_launcher/url_launcher.dart';

class AuthSession {
  AuthSession(this.accessToken);
  final String accessToken;
}

/// Native public OAuth client: system browser + PKCE. Central tokens are handed
/// to the Bookfolio backend and never persisted on the device.
class AuthController extends ChangeNotifier {
  static const _tokenKey = 'bookfolio_sso_access_token_v1';
  static const _storage = FlutterSecureStorage();
  static const _appAuth = FlutterAppAuth();
  static const _apiBase = String.fromEnvironment('BOOKFOLIO_API_BASE_URL');
  static const _clientId = String.fromEnvironment('ENJOY_SSO_MOBILE_CLIENT_ID');
  static const _issuer = String.fromEnvironment('ENJOY_SSO_ISSUER', defaultValue: 'https://tynpcelplhlrrtgmegar.supabase.co/auth/v1');
  static const _redirect = 'app.bookfolio.seogadam://oauthredirect';
  AuthSession? _session;
  bool _isLoading = false;
  bool _isRestoring = true;
  bool _checking = false;
  bool _loggingOut = false;
  String? _error;
  DateTime? _lastCheck;
  DateTime? _lastActivity;
  Timer? _timer;
  AuthSession? get session => _session;
  bool get isLoading => _isLoading;
  bool get isRestoring => _isRestoring;
  bool get isAuthenticated => _session != null;
  String? get error => _error;
  List<String> get loginTrace => const [];
  void clearError() { _error = null; notifyListeners(); }
  void clearLoginTrace() {}
  Uri _uri(String path) => Uri.parse('${_apiBase.replaceAll(RegExp(r'/+$'), '')}$path');
  Map<String,String> get _headers => {'Authorization':'Bearer ${_session?.accessToken}', 'Content-Type':'application/json'};
  void _startChecks() { _timer?.cancel(); _timer = Timer.periodic(const Duration(seconds:15), (_) => unawaited(maybeRefreshSession())); }
  Future<void> _store(String token) async { await _storage.write(key:_tokenKey,value:token); _session=AuthSession(token); _startChecks(); notifyListeners(); }
  Future<void> _clear() async { _timer?.cancel(); _session=null; await _storage.delete(key:_tokenKey); notifyListeners(); }
  Future<void> restoreSession() async {
    try {
      // Legacy direct-login JWTs are deliberately invalid after the SSO migration.
      await _storage.delete(key:'bookfolio_access_token');
      final prefs=await SharedPreferences.getInstance(); await prefs.remove('bookfolio_access_token');
      final token=await _storage.read(key:_tokenKey);
      if(token!=null&&token.isNotEmpty){_session=AuthSession(token);await maybeRefreshSession(bypassDebounce:true);if(_session!=null)_startChecks();}
    } catch (_) { _error='로그인 상태를 확인하지 못했습니다. 네트워크 연결을 확인해 주세요.'; }
    finally { _isRestoring=false; notifyListeners(); }
  }
  Future<void> signInWithSso() async {
    if(_isLoading)return; _isLoading=true;_error=null;notifyListeners();
    try {
      if(kIsWeb)throw StateError('웹 서비스에서 Enjoy ID로 로그인해 주세요.');
      if(_clientId.isEmpty||_apiBase.isEmpty)throw StateError('통합 로그인 설정이 필요합니다.');
      final tokens=await _appAuth.authorizeAndExchangeCode(AuthorizationTokenRequest(_clientId,_redirect,discoveryUrl:'$_issuer/.well-known/openid-configuration',scopes:['openid','email','profile']));
      if(tokens.accessToken==null||tokens.refreshToken==null)throw StateError('인증 토큰이 발급되지 않았습니다.');
      final response=await http.post(_uri('/api/auth/sso/mobile/exchange'),headers:{'Content-Type':'application/json'},body:jsonEncode({'accessToken':tokens.accessToken,'refreshToken':tokens.refreshToken})).timeout(const Duration(seconds:20));
      final body=jsonDecode(response.body) as Map<String,dynamic>;
      if(response.statusCode!=200)throw StateError(body['error']?.toString()??'로그인에 실패했습니다.');
      await _store(body['accessToken'] as String);
    } on FlutterAppAuthUserCancelledException { /* Closing the browser is not an error. */ }
    catch(e){_error=e is StateError?e.message.toString():'로그인을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.';}
    finally{_isLoading=false;notifyListeners();}
  }
  Future<bool> maybeRefreshSession({bool bypassDebounce=false}) async {
    if(_session==null||_checking)return false;
    if(!bypassDebounce&&_lastCheck!=null&&DateTime.now().difference(_lastCheck!)<const Duration(seconds:15))return false;
    _checking=true;_lastCheck=DateTime.now();final original=_session;
    try{
      final response=await http.post(_uri('/api/auth/mobile/refresh'),headers:_headers).timeout(const Duration(seconds:15));
      if(_session!=original)return false;
      if(response.statusCode==401||response.statusCode==403){await _clear();return false;}
      if(response.statusCode!=200)return false;
      await _store((jsonDecode(response.body) as Map<String,dynamic>)['accessToken'] as String);return true;
    }catch(_){return false;}finally{_checking=false;}
  }
  Future<bool> handleUnauthorizedResponse()=>maybeRefreshSession(bypassDebounce:true);
  Future<void> recordActivity() async {
    if(_session==null||_lastActivity!=null&&DateTime.now().difference(_lastActivity!)<const Duration(seconds:15))return;
    _lastActivity=DateTime.now();
    try{final response=await http.post(_uri('/api/auth/sso/session'),headers:_headers,body:jsonEncode({'action':'activity'})).timeout(const Duration(seconds:10));if(response.statusCode==401||response.statusCode==403)await _clear();}catch(_){}
  }
  Future<void> signOut() async {
    if(_loggingOut)return;_loggingOut=true;
    try{if(_session!=null){final response=await http.post(_uri('/api/auth/sso/session'),headers:_headers,body:jsonEncode({'action':'logout'})).timeout(const Duration(seconds:15));if(response.statusCode==200){final url=(jsonDecode(response.body) as Map<String,dynamic>)['logoutUrl'];if(url is String)await launchUrl(Uri.parse(url),mode:LaunchMode.externalApplication);}else{_error='중앙 로그아웃을 완료하지 못했습니다. 통합 로그인 페이지에서도 로그아웃해 주세요.';}}}
    catch(_){_error='네트워크 오류로 중앙 로그아웃을 확인하지 못했습니다.';}
    finally{await _clear();_loggingOut=false;}
  }
  Future<void> signIn({required String email,required String password})=>signInWithSso();
  Future<void> signInWithGoogle()=>signInWithSso();
  Future<void> signInWithKakao()=>signInWithSso();
  Future<void> signUp({required String email,required String password,String? name,String? gender,String? birthDateIso,List<int>? avatarBytes,String? avatarFileName,String? avatarMimeType})=>signInWithSso();
  Future<Uri?> startWebSessionTransfer({String callbackPath='/dashboard'}) async {
    if(!callbackPath.startsWith('/')||callbackPath.startsWith('//'))callbackPath='/dashboard';return _uri('/login').replace(queryParameters:{'callbackUrl':callbackPath});
  }
  Future<bool> openWebSessionTransfer({String callbackPath='/dashboard'}) async =>launchUrl((await startWebSessionTransfer(callbackPath:callbackPath))!,mode:LaunchMode.externalApplication);
  @override void dispose(){_timer?.cancel();super.dispose();}
}
