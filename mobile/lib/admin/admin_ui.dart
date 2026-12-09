import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart';

import '../ui.dart';

// "Quiet Ledger" admin look, shared with the web console: slate neutrals, Zoltan pink for the one main action.
const zoltan = Color(0xFFD6194A);
const zoltan700 = Color(0xFFB8123D);
const zoltan50 = Color(0xFFFFF0F4);
const ground = Color(0xFFF6F7F9);
const border = Color(0xFFE4E7EC);
const slate600 = Color(0xFF475569);
const slate500 = Color(0xFF64748B);
const danger = Color(0xFFB91C1C);

/// Admin screens always use Zoltan pink; the kiosk colour chosen in device setup is for customers only.
final adminTheme = buildTheme(primary: zoltan, buttonHeight: 52, buttonText: 16, ground: ground).copyWith(
  appBarTheme: const AppBarTheme(
    backgroundColor: Colors.white,
    foregroundColor: ink,
    elevation: 0,
    scrolledUnderElevation: 0,
    shape: Border(bottom: BorderSide(color: border)),
  ),
);

/// Wraps a pushed admin route so it gets [adminTheme] (routes take the app theme, not their parent's).
Widget admin(Widget child) => Theme(data: adminTheme, child: child);

const _months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/// "23 Nov 2026, 14:05" in device local time; [time] false drops the clock. Bad input comes back unchanged.
String fmtDate(Object? iso, {bool time = true}) {
  final d = DateTime.tryParse('${iso ?? ''}')?.toLocal();
  if (d == null) return iso == null ? '—' : '$iso';
  String two(int n) => n.toString().padLeft(2, '0');
  final day = '${d.day} ${_months[d.month - 1]} ${d.year}';
  return time ? '$day, ${two(d.hour)}:${two(d.minute)}' : day;
}

/// "112500.00" → "1,12,500" (Indian grouping, paise only when not zero).
String fmtMoney(Object? amount) {
  final v = double.tryParse('${amount ?? ''}');
  if (v == null) return '${amount ?? '—'}';
  final parts = v.toStringAsFixed(2).split('.');
  var whole = parts[0], out = '';
  final neg = whole.startsWith('-');
  if (neg) whole = whole.substring(1);
  if (whole.length > 3) {
    out = ',${whole.substring(whole.length - 3)}';
    whole = whole.substring(0, whole.length - 3);
    while (whole.length > 2) {
      out = ',${whole.substring(whole.length - 2)}$out';
      whole = whole.substring(0, whole.length - 2);
    }
    out = '$whole$out';
  } else {
    out = whole;
  }
  return '${neg ? '-' : ''}$out${parts[1] == '00' ? '' : '.${parts[1]}'}';
}

String initials(String name) =>
    name.trim().split(RegExp(r'\s+')).where((w) => w.isNotEmpty).take(2).map((w) => w[0].toUpperCase()).join();

const packageLabel = {'VISA': 'Visa', 'TRAVEL': 'Travel', 'BOTH': 'Visa + Travel'};

// label, background, foreground
const _status = {
  'DRAFT': ('Draft', Color(0xFFF1F5F9), Color(0xFF334155)),
  'SENT': ('Sent', Color(0xFFE0F2FE), Color(0xFF075985)),
  'OPENED': ('Opened', Color(0xFFE0E7FF), Color(0xFF3730A3)),
  'VERIFIED': ('Verified', Color(0xFFFEF3C7), Color(0xFF92400E)),
  'SIGNED': ('Signed', Color(0xFFE7F6EE), Color(0xFF166534)),
  'EXPIRED': ('Expired', Color(0xFFFFEDD5), Color(0xFF9A3412)),
  'CANCELLED': ('Cancelled', Color(0xFFFEE2E2), Color(0xFF991B1B)),
};

class StatusPill extends StatelessWidget {
  const StatusPill(this.status, {super.key});
  final String status;
  @override
  Widget build(BuildContext context) {
    final (label, bg, fg) = _status[status] ?? (status, const Color(0xFFF1F5F9), slate600);
    return Container(
      padding: const EdgeInsets.fromLTRB(8, 3, 10, 3),
      decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(99)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 6,
            height: 6,
            decoration: BoxDecoration(color: fg, shape: BoxShape.circle),
          ),
          const SizedBox(width: 6),
          Text(
            label,
            style: TextStyle(color: fg, fontSize: 12, fontWeight: FontWeight.w600),
          ),
        ],
      ),
    );
  }
}

const _rank = {'SENT': 1, 'OPENED': 2, 'VERIFIED': 3, 'SIGNED': 4};
int statusRank(Object? status) => _rank[status] ?? 0;

/// Four bars: sent → opened → OTP verified → signed.
class SigningProgress extends StatelessWidget {
  const SigningProgress(this.status, {super.key});
  final String status;
  @override
  Widget build(BuildContext context) {
    final n = statusRank(status);
    final on = status == 'SIGNED' ? const Color(0xFF16A34A) : zoltan;
    return Semantics(
      label: '$n of 4 signing steps done',
      child: Row(
        children: [
          for (var i = 1; i <= 4; i++)
            Expanded(
              child: Container(
                height: 4,
                margin: EdgeInsets.only(right: i < 4 ? 3 : 0),
                decoration: BoxDecoration(color: i <= n ? on : border, borderRadius: BorderRadius.circular(3)),
              ),
            ),
        ],
      ),
    );
  }
}

/// White bordered card with an optional bold title.
class AdminCard extends StatelessWidget {
  const AdminCard({super.key, this.title, this.subtitle, required this.children, this.padding = 16, this.color});
  final String? title, subtitle;
  final List<Widget> children;
  final double padding;
  final Color? color;
  @override
  Widget build(BuildContext context) => Container(
    padding: EdgeInsets.all(padding),
    decoration: BoxDecoration(
      color: color ?? Colors.white,
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: color == null ? border : Colors.transparent),
    ),
    // Material: switch and list tiles paint on the nearest Material, not on this box.
    child: Material(
      type: MaterialType.transparency,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (title != null)
            Text(
              title!,
              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: ink),
            ),
          if (subtitle != null) ...[
            const SizedBox(height: 2),
            Text(subtitle!, style: const TextStyle(fontSize: 14, height: 1.4, color: slate500)),
          ],
          if (title != null || subtitle != null) const SizedBox(height: 12),
          ...children,
        ],
      ),
    ),
  );
}

/// Large page title used at the top of each tab.
class TabHeader extends StatelessWidget {
  const TabHeader(this.title, {super.key, this.subtitle, this.trailing, this.bottom});
  final String title;
  final String? subtitle;
  final Widget? trailing, bottom;
  @override
  Widget build(BuildContext context) => Container(
    padding: EdgeInsets.fromLTRB(20, MediaQuery.paddingOf(context).top + 16, 20, 14),
    decoration: const BoxDecoration(
      color: Colors.white,
      border: Border(bottom: BorderSide(color: border)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                title,
                style: GoogleFonts.plusJakartaSans(fontSize: 26, fontWeight: FontWeight.w800, color: ink),
              ),
            ),
            ?trailing,
          ],
        ),
        if (subtitle != null) ...[
          const SizedBox(height: 4),
          Text(subtitle!, style: const TextStyle(fontSize: 15, color: slate600)),
        ],
        if (bottom != null) ...[const SizedBox(height: 14), bottom!],
      ],
    ),
  );
}

class Initials extends StatelessWidget {
  const Initials(this.name, {super.key, this.size = 40});
  final String name;
  final double size;
  @override
  Widget build(BuildContext context) => ExcludeSemantics(
    child: Container(
      width: size,
      height: size,
      alignment: Alignment.center,
      decoration: const BoxDecoration(color: Color(0xFFE0E7FF), shape: BoxShape.circle),
      child: Text(
        initials(name),
        style: TextStyle(color: const Color(0xFF3730A3), fontWeight: FontWeight.w700, fontSize: size * 0.34),
      ),
    ),
  );
}

/// Label on the left, value on the right; long values wrap.
class KeyValue extends StatelessWidget {
  const KeyValue(this.k, this.v, {super.key, this.mono = false});
  final String k, v;
  final bool mono;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 10),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(k, style: const TextStyle(color: slate500, fontSize: 15)),
        const SizedBox(width: 16),
        Expanded(
          child: Text(
            v,
            textAlign: TextAlign.right,
            style: TextStyle(
              fontSize: mono ? 13 : 15,
              fontWeight: FontWeight.w500,
              color: ink,
              fontFamily: mono ? 'monospace' : null,
            ),
          ),
        ),
      ],
    ),
  );
}
