import 'dart:ui';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

const _supported = <String>{
  'en','de','fr','ar','es','it','tr','hi','zh','pt',
};

class LocaleController extends StateNotifier<Locale> {
  LocaleController() : super(_negotiate(PlatformDispatcher.instance.locale)) {
    _restore();
  }

  Future<void> _restore() async {
    final prefs = await SharedPreferences.getInstance();
    final saved = prefs.getString('locale');
    if (saved != null && _supported.contains(saved)) {
      state = Locale(saved);
    }
  }

  Future<void> set(String code) async {
    if (!_supported.contains(code)) return;
    state = Locale(code);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('locale', code);
  }

  static Locale _negotiate(Locale system) {
    final code = system.languageCode.toLowerCase();
    return Locale(_supported.contains(code) ? code : 'en');
  }
}

final localeControllerProvider =
    StateNotifierProvider<LocaleController, Locale>((ref) => LocaleController());

const supportedLocaleCodes = _supported;
