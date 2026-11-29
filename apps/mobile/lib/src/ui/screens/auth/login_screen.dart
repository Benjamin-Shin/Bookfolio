import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import 'package:seogadam_mobile/src/state/auth_controller.dart';
class LoginScreen extends StatelessWidget {
 const LoginScreen({super.key});
 @override Widget build(BuildContext context){final auth=context.watch<AuthController>();return Scaffold(body:SafeArea(child:Center(child:SingleChildScrollView(padding:const EdgeInsets.all(32),child:ConstrainedBox(constraints:const BoxConstraints(maxWidth:420),child:Column(mainAxisSize:MainAxisSize.min,children:[const Icon(Icons.auto_stories,size:64),const SizedBox(height:24),Text('서가담',style:Theme.of(context).textTheme.headlineLarge),const SizedBox(height:16),const Text('Enjoy ID로 로그인하고 서가와 독서 기록을 이어가세요.',textAlign:TextAlign.center),const SizedBox(height:24),FilledButton(onPressed:auth.isLoading?null:auth.signInWithSso,child:Text(auth.isLoading?'로그인 중…':'Enjoy ID 통합 로그인')),if(auth.error!=null)Padding(padding:const EdgeInsets.only(top:16),child:Text(auth.error!,style:TextStyle(color:Theme.of(context).colorScheme.error))),const SizedBox(height:16),const Text('회원가입 · 이메일 · 구글 · 카카오 로그인을\n통합 로그인 화면에서 제공합니다.',textAlign:TextAlign.center)]))))));}
}
