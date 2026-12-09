import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart' show GoogleFonts;

import '../api.dart';
import '../ui.dart';
import 'admin_home.dart';
import 'admin_ui.dart';

class AdminLoginScreen extends StatefulWidget {
  const AdminLoginScreen({super.key});
  @override
  State<AdminLoginScreen> createState() => _AdminLoginScreenState();
}

class _AdminLoginScreenState extends State<AdminLoginScreen> {
  final _email = TextEditingController(), _pw = TextEditingController();
  bool _busy = false, _show = false;
  String _err = '';

  Future<void> _login() async {
    setState(() {
      _busy = true;
      _err = '';
    });
    try {
      final me = await StaffApi.i.login(_email.text.trim(), _pw.text);
      _pw.clear();
      if (!mounted) return;
      Navigator.pushReplacement(context, MaterialPageRoute(builder: (_) => AdminHome(me: me)));
    } on ApiError catch (e) {
      _err = e.message;
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Widget _label(String t) => Padding(
    padding: const EdgeInsets.only(bottom: 8),
    child: Text(
      t,
      style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: ink),
    ),
  );

  @override
  Widget build(BuildContext context) => Theme(
    data: adminTheme,
    child: Scaffold(
      backgroundColor: Colors.white,
      body: ListView(
        padding: EdgeInsets.zero,
        children: [
          Container(
            color: ink,
            padding: EdgeInsets.fromLTRB(8, MediaQuery.paddingOf(context).top + 4, 24, 28),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const BackButton(color: Colors.white),
                gap(28),
                Padding(
                  padding: const EdgeInsets.only(left: 16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Staff sign in',
                        style: GoogleFonts.plusJakartaSans(
                          fontSize: 28,
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                        ),
                      ),
                      gap(6),
                      const Text(
                        'Manage agreements and set up this device for customers.',
                        style: TextStyle(fontSize: 15, color: Color(0xFFCBD5E1)),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 480),
              child: Padding(
                padding: const EdgeInsets.fromLTRB(24, 28, 24, 24),
                child: AutofillGroup(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _label('Work email'),
                      TextField(
                        controller: _email,
                        keyboardType: TextInputType.emailAddress,
                        autocorrect: false,
                        autofillHints: const [AutofillHints.username],
                        textInputAction: TextInputAction.next,
                        style: const TextStyle(fontSize: 17),
                      ),
                      gap(18),
                      _label('Password'),
                      TextField(
                        controller: _pw,
                        obscureText: !_show,
                        autofillHints: const [AutofillHints.password],
                        onSubmitted: (_) => _login(),
                        style: const TextStyle(fontSize: 17),
                        decoration: InputDecoration(
                          suffixIcon: IconButton(
                            tooltip: _show ? 'Hide password' : 'Show password',
                            icon: Icon(_show ? Icons.visibility_off_outlined : Icons.visibility_outlined),
                            onPressed: () => setState(() => _show = !_show),
                          ),
                        ),
                      ),
                      if (_err.isNotEmpty) ...[gap(), ErrorText(_err)],
                      gap(24),
                      FilledButton(
                        style: FilledButton.styleFrom(minimumSize: const Size.fromHeight(54)),
                        onPressed: _busy ? null : _login,
                        child: Busy(busy: _busy, label: 'Sign in'),
                      ),
                      gap(14),
                      const Text(
                        'Forgot your password? Ask an admin to reset it.',
                        textAlign: TextAlign.center,
                        style: TextStyle(color: slate500),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    ),
  );
}
