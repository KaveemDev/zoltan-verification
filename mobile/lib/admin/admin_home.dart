import 'package:flutter/material.dart';
import 'package:google_fonts/google_fonts.dart' show GoogleFonts;
import 'package:pdfrx/pdfrx.dart';

import '../api.dart';
import '../legal.dart';
import '../ui.dart';
import 'admin_ui.dart';
import 'kiosk_setup.dart';

class AdminHome extends StatefulWidget {
  const AdminHome({super.key, required this.me});
  final Map<String, dynamic> me;
  @override
  State<AdminHome> createState() => _AdminHomeState();
}

class _AdminHomeState extends State<AdminHome> {
  int _tab = 0;
  bool get isAdmin => widget.me['role'] == 'ADMIN';

  @override
  Widget build(BuildContext context) {
    final tabs = <(IconData, IconData, String, Widget)>[
      (Icons.description_outlined, Icons.description, 'Agreements', AgreementsTab(isAdmin: isAdmin, me: widget.me)),
      (Icons.tablet_android_outlined, Icons.tablet_android, 'Device', _DeviceTab(isAdmin: isAdmin)),
      if (isAdmin) (Icons.layers_outlined, Icons.layers, 'Templates', const TemplatesTab()),
      (Icons.settings_outlined, Icons.settings, 'Settings', SettingsTab(me: widget.me)),
    ];
    final i = _tab.clamp(0, tabs.length - 1);
    final body = IndexedStack(index: i, children: [for (final t in tabs) t.$4]);
    final wide = MediaQuery.sizeOf(context).width >= 840;

    return Theme(
      data: adminTheme,
      child: Scaffold(
        body: wide
            ? Row(
                children: [
                  NavigationRail(
                    selectedIndex: i,
                    onDestinationSelected: (v) => setState(() => _tab = v),
                    labelType: NavigationRailLabelType.all,
                    backgroundColor: Colors.white,
                    indicatorColor: zoltan50,
                    selectedIconTheme: const IconThemeData(color: zoltan700),
                    selectedLabelTextStyle: GoogleFonts.inter(color: zoltan700, fontWeight: FontWeight.w700),
                    leading: Padding(
                      padding: const EdgeInsets.symmetric(vertical: 12),
                      child: Image.asset('assets/logo.png', height: 28),
                    ),
                    destinations: [
                      for (final t in tabs)
                        NavigationRailDestination(icon: Icon(t.$1), selectedIcon: Icon(t.$2), label: Text(t.$3)),
                    ],
                  ),
                  const VerticalDivider(width: 1, color: border),
                  Expanded(child: body),
                ],
              )
            : body,
        bottomNavigationBar: wide
            ? null
            : NavigationBar(
                selectedIndex: i,
                onDestinationSelected: (v) => setState(() => _tab = v),
                backgroundColor: Colors.white,
                indicatorColor: zoltan50,
                surfaceTintColor: Colors.transparent,
                destinations: [
                  for (final t in tabs)
                    NavigationDestination(
                      icon: Icon(t.$1),
                      selectedIcon: Icon(t.$2, color: zoltan700),
                      label: t.$3,
                    ),
                ],
              ),
      ),
    );
  }
}

String _msg(Object e) => e is ApiError ? e.message : '$e';

/// Centred, width-limited column so tablets get a readable line length.
Widget _readable(Widget child) => Align(
  alignment: Alignment.topCenter,
  child: ConstrainedBox(constraints: const BoxConstraints(maxWidth: 760), child: child),
);

class _DeviceTab extends StatelessWidget {
  const _DeviceTab({required this.isAdmin});
  final bool isAdmin;
  @override
  Widget build(BuildContext context) => Column(
    children: [
      const TabHeader('Device setup', subtitle: 'What customers see when they sign on this device.'),
      Expanded(child: KioskSetup(isAdmin: isAdmin)),
    ],
  );
}

const _filters = [
  ('', 'All'),
  ('SENT', 'Sent'),
  ('OPENED', 'Opened'),
  ('VERIFIED', 'Verified'),
  ('SIGNED', 'Signed'),
  ('EXPIRED', 'Expired'),
  ('CANCELLED', 'Cancelled'),
];

class AgreementsTab extends StatefulWidget {
  const AgreementsTab({super.key, required this.isAdmin, required this.me});
  final bool isAdmin;
  final Map<String, dynamic> me;
  @override
  State<AgreementsTab> createState() => _AgreementsTabState();
}

class _AgreementsTabState extends State<AgreementsTab> {
  final _q = TextEditingController();
  String _status = '';
  Future<List>? _f;

  @override
  void initState() {
    super.initState();
    _reload();
  }

  Future<List> _load() {
    final q = _q.text.trim();
    return StaffApi.i
        .call(
          'GET',
          '/agreements?pageSize=50'
              '${q.isEmpty ? '' : '&q=${Uri.encodeQueryComponent(q)}'}'
              '${_status.isEmpty ? '' : '&status=$_status'}',
        )
        .then((r) => (r as Map)['items'] as List);
  }

  // Block body: an arrow would make setState's callback return the Future, which Flutter rejects.
  void _reload() => setState(() {
    _f = _load();
  });

  @override
  Widget build(BuildContext context) => Column(
    children: [
      TabHeader(
        'Agreements',
        trailing: Semantics(
          label: '${widget.me['name']}, ${widget.isAdmin ? 'admin' : 'staff'}',
          child: Initials('${widget.me['name']}'),
        ),
        bottom: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            TextField(
              controller: _q,
              textInputAction: TextInputAction.search,
              onSubmitted: (_) => _reload(),
              style: const TextStyle(fontSize: 16),
              decoration: InputDecoration(
                hintText: 'Name, phone or ID',
                prefixIcon: const Icon(Icons.search, color: slate500),
                filled: true,
                fillColor: const Color(0xFFF1F5F9),
                contentPadding: const EdgeInsets.symmetric(vertical: 12),
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide.none),
                enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(12), borderSide: BorderSide.none),
              ),
            ),
            const SizedBox(height: 12),
            SizedBox(
              height: 40,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: _filters.length,
                separatorBuilder: (_, _) => const SizedBox(width: 8),
                itemBuilder: (_, i) {
                  final (value, label) = _filters[i];
                  final on = _status == value;
                  return ChoiceChip(
                    label: Text(label),
                    selected: on,
                    showCheckmark: false,
                    onSelected: (_) {
                      _status = value;
                      _reload();
                    },
                    labelStyle: TextStyle(
                      color: on ? Colors.white : const Color(0xFF334155),
                      fontWeight: FontWeight.w600,
                    ),
                    selectedColor: ink,
                    backgroundColor: Colors.white,
                    side: BorderSide(color: on ? ink : const Color(0xFFD0D5DD)),
                    shape: const StadiumBorder(),
                  );
                },
              ),
            ),
          ],
        ),
      ),
      Expanded(
        child: FutureBuilder<List>(
          future: _f,
          builder: (c, s) {
            if (s.connectionState != ConnectionState.done) return const Center(child: CircularProgressIndicator());
            if (s.hasError) {
              return Center(
                child: Padding(padding: const EdgeInsets.all(24), child: ErrorText(_msg(s.error!))),
              );
            }
            final items = s.data!;
            return RefreshIndicator(
              onRefresh: () async {
                final f = _load();
                setState(() => _f = f);
                await f.catchError((_) => <dynamic>[]);
              },
              child: items.isEmpty
                  ? ListView(
                      padding: const EdgeInsets.all(40),
                      children: [
                        const Text(
                          'No agreements found',
                          textAlign: TextAlign.center,
                          style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600, color: ink),
                        ),
                        gap(6),
                        Text(
                          _q.text.isNotEmpty || _status.isNotEmpty
                              ? 'Try another search or filter.'
                              : 'Agreements created here or on the web appear in this list.',
                          textAlign: TextAlign.center,
                          style: const TextStyle(color: slate500),
                        ),
                      ],
                    )
                  : ListView.separated(
                      padding: const EdgeInsets.all(16),
                      itemCount: items.length,
                      separatorBuilder: (_, _) => const SizedBox(height: 10),
                      itemBuilder: (_, i) => _readable(_row(c, items[i] as Map)),
                    ),
            );
          },
        ),
      ),
    ],
  );

  Widget _row(BuildContext c, Map a) => Material(
    color: Colors.white,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(14),
      side: const BorderSide(color: border),
    ),
    child: InkWell(
      borderRadius: BorderRadius.circular(14),
      onTap: () async {
        await Navigator.push(
          c,
          MaterialPageRoute(
            builder: (_) => admin(AgreementDetail(id: '${a['id']}', isAdmin: widget.isAdmin)),
          ),
        );
        _reload();
      },
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${a['customerName']}',
                        style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: ink),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        '${formatPackage(a['packageType'], a['customService'], title: true)} · ${a['destination']}',
                        style: const TextStyle(fontSize: 13, color: slate500),
                      ),
                      if (a['status'] == 'SIGNED' && (a['signedCopyOpenedAt'] != null || a['signedCopySentAt'] != null))
                        Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Text(
                            a['signedCopyOpenedAt'] != null
                                ? 'Signed email opened'
                                : 'Signed email sent · not opened',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: a['signedCopyOpenedAt'] != null
                                  ? const Color(0xFF15803D)
                                  : const Color(0xFFB45309),
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
                StatusPill('${a['status']}'),
              ],
            ),
            const SizedBox(height: 12),
            Row(
              children: [
                Expanded(child: SigningProgress('${a['status']}')),
                const SizedBox(width: 12),
                Text(fmtDate(a['createdAt'], time: false), style: const TextStyle(fontSize: 12, color: slate500)),
              ],
            ),
          ],
        ),
      ),
    ),
  );
}

const _steps = [
  ('CREATED', 'Created'),
  ('MESSAGE_SENT', 'Link sent'),
  ('OPENED', 'Opened'),
  ('OTP_VERIFIED', 'OTP verified'),
  ('SIGNED', 'Signed'),
];

class AgreementDetail extends StatefulWidget {
  const AgreementDetail({super.key, required this.id, required this.isAdmin});
  final String id;
  final bool isAdmin; // staff may not cancel agreements; the server enforces it too
  @override
  State<AgreementDetail> createState() => _AgreementDetailState();
}

class _AgreementDetailState extends State<AgreementDetail> {
  Map? _a;
  String _err = '';
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _act('GET', '');
  }

  Future<void> _act(String method, String path, {Object? body, String? done}) async {
    setState(() {
      _busy = true;
      _err = '';
    });
    try {
      final r = await StaffApi.i.call(method, '/agreements/${widget.id}$path', body: body) as Map;
      _a = (path == '/resend' || path == '/resend-signed-copy') ? r['agreement'] as Map : r;
      final note = path == '/resend'
          ? (r['sent'] == true ? 'Link sent.' : 'Could not send the link.')
          : path == '/resend-signed-copy'
              ? (r['sent'] == true ? 'Signed copy email sent.' : 'Could not send the signed copy email.')
              : done;
      if (note != null && mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(note)));
    } catch (e) {
      _err = _msg(e);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final a = _a;
    final open = a != null && const ['SENT', 'OPENED', 'VERIFIED'].contains(a['status']);
    final purged = a?['purgedAt'] != null;
    return Scaffold(
      appBar: AppBar(
        title: const Text('Agreement', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
      ),
      bottomNavigationBar: a == null || purged || !(open || a['signedPdfSha256'] != null)
          ? null
          : SafeArea(
              child: Container(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 12),
                decoration: const BoxDecoration(
                  color: Colors.white,
                  border: Border(top: BorderSide(color: border)),
                ),
                child: open
                    ? FilledButton.icon(
                        onPressed: _busy ? null : _confirmResend,
                        icon: const Icon(Icons.send_outlined),
                        label: const Text('Resend signing link'),
                      )
                    : FilledButton.icon(
                        onPressed: () => _viewPdf('signed'),
                        icon: const Icon(Icons.picture_as_pdf_outlined),
                        label: const Text('View signed PDF'),
                      ),
              ),
            ),
      body: a == null
          ? Center(
              child: _err.isEmpty
                  ? const CircularProgressIndicator()
                  : Padding(padding: const EdgeInsets.all(24), child: ErrorText(_err)),
            )
          : ListView(
              padding: const EdgeInsets.fromLTRB(16, 20, 16, 24),
              children: [
                for (final w in _sections(a, open, purged))
                  _readable(Padding(padding: const EdgeInsets.only(bottom: 14), child: w)),
              ],
            ),
    );
  }

  List<Widget> _sections(Map a, bool open, bool purged) {
    final events = (a['events'] as List? ?? []).cast<Map>();
    return [
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          StatusPill('${a['status']}'),
          gap(8),
          Text(
            '${a['customerName']}',
            style: GoogleFonts.plusJakartaSans(fontSize: 26, fontWeight: FontWeight.w800, color: ink),
          ),
          gap(4),
          Text(
            '${formatPackage(a['packageType'], a['customService'], title: true)} · ${a['destination']} · ${a['currency']} ${fmtMoney(a['price'])}',
            style: const TextStyle(fontSize: 15, color: slate600),
          ),
        ],
      ),
      if (purged)
        AdminCard(
          color: const Color(0xFFE2E8F0),
          children: [
            Text('Personal data was purged on ${fmtDate(a['purgedAt'])}.', style: const TextStyle(color: ink)),
          ],
        ),
      if (open && a['tokenExpiresAt'] != null)
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: const Color(0xFFFFF7ED),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: const Color(0xFFFED7AA)),
          ),
          child: Row(
            children: [
              const Icon(Icons.schedule, color: Color(0xFF9A3412)),
              const SizedBox(width: 12),
              Expanded(
                child: Text(
                  'Link expires ${fmtDate(a['tokenExpiresAt'])}',
                  style: const TextStyle(fontWeight: FontWeight.w700, color: Color(0xFF7C2D12)),
                ),
              ),
            ],
          ),
        ),
      if (_err.isNotEmpty) ErrorText(_err),
      if (!purged) AdminCard(title: 'Progress', children: [_progress(a, events)]),
      AdminCard(
        padding: 16,
        children: [
          KeyValue('Mobile', '${a['customerPhone']}'),
          KeyValue('Email', '${a['customerEmail'] ?? '—'}'),
          KeyValue('Template', 'v${a['templateVersion']}'),
          KeyValue('Created by', '${(a['createdBy'] as Map?)?['name'] ?? '—'}'),
          KeyValue('Created', fmtDate(a['createdAt'])),
          if (a['signedAt'] != null) KeyValue('Signed', fmtDate(a['signedAt'])),
          if (a['status'] == 'SIGNED')
            KeyValue(
              'Signed copy email',
              a['signedCopyOpenedAt'] != null
                  ? 'Opened · ${fmtDate(a['signedCopyOpenedAt'])}'
                  : a['signedCopySentAt'] != null
                      ? 'Sent · ${fmtDate(a['signedCopySentAt'])} (not opened)'
                      : 'Not sent',
            ),
          if (a['notes'] != null) KeyValue('Notes', '${a['notes']}'),
          KeyValue('ID', '${a['id']}', mono: true),
        ],
      ),
      if (!purged)
        AdminCard(
          title: 'Documents',
          children: [
            if (a['signedPdfSha256'] != null) ...[_docButton('Signed agreement', 'signed'), gap(8)],
            _docButton('Original agreement', 'original'),
            if (a['status'] == 'SIGNED' && a['customerEmail'] != null) ...[
              gap(10),
              OutlinedButton.icon(
                style: OutlinedButton.styleFrom(
                  foregroundColor: ink,
                  side: const BorderSide(color: border),
                ),
                onPressed: _busy ? null : () => _act('POST', '/resend-signed-copy'),
                icon: const Icon(Icons.email_outlined),
                label: const Text('Resend signed copy email'),
              ),
            ],
            if (a['signedPdfSha256'] == null) ...[
              gap(10),
              const Text('The signed PDF and video appear once the customer signs.', style: TextStyle(color: slate500)),
            ],
            if (a['hasVideo'] == true) ...[
              gap(10),
              Text(
                'Confirmation video recorded · ${a['videoDurationSec']} s. Watch it in the web console.',
                style: const TextStyle(color: slate500),
              ),
            ],
          ],
        ),
      if (open)
        AdminCard(
          title: 'Link',
          children: [
            OutlinedButton(
              style: OutlinedButton.styleFrom(
                foregroundColor: ink,
                side: const BorderSide(color: Color(0xFFD0D5DD)),
              ),
              onPressed: _busy
                  ? null
                  : () => _act('POST', '/extend', body: {'hours': 24}, done: 'Link extended by 24 hours.'),
              child: const Text('Extend by 24 hours'),
            ),
            if (widget.isAdmin) ...[
              gap(10),
              OutlinedButton(
                style: OutlinedButton.styleFrom(
                  foregroundColor: danger,
                  side: const BorderSide(color: Color(0xFFFCA5A5)),
                ),
                onPressed: _busy ? null : _confirmCancel,
                child: const Text('Cancel agreement…'),
              ),
            ],
          ],
        ),
      if (!purged)
        AdminCard(
          title: 'Technical details',
          children: [
            KeyValue('Consent wording', '${a['consentTextVersion'] ?? '—'}'),
            KeyValue('Retention due', fmtDate(a['retentionDueAt'])),
            KeyValue('Original hash', '${a['originalPdfSha256'] ?? '—'}', mono: true),
            KeyValue('Signed hash', '${a['signedPdfSha256'] ?? '—'}', mono: true),
            KeyValue('Video hash', '${a['videoSha256'] ?? '—'}', mono: true),
          ],
        ),
      if (events.isNotEmpty)
        AdminCard(
          title: 'Activity',
          children: [
            for (final e in events.reversed)
              Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            _eventLabel('${e['type']}'),
                            style: const TextStyle(fontWeight: FontWeight.w500, fontSize: 15, color: ink),
                          ),
                          if (e['ip'] != null)
                            Text(
                              '${e['ip']}',
                              style: const TextStyle(fontSize: 12, color: slate500, fontFamily: 'monospace'),
                            ),
                        ],
                      ),
                    ),
                    Text(fmtDate(e['createdAt']), style: const TextStyle(fontSize: 12, color: slate500)),
                  ],
                ),
              ),
          ],
        ),
    ];
  }

  static String _eventLabel(String t) {
    final s = t.replaceAll('_', ' ').toLowerCase();
    return s.replaceFirst('otp', 'OTP').replaceRange(0, 1, s[0].toUpperCase());
  }

  /// Vertical steps. The status covers steps whose event is missing (e.g. an older or purged trail).
  Widget _progress(Map a, List<Map> events) {
    final rank = statusRank(a['status']);
    final nextIdx = [
      for (var i = 0; i < _steps.length; i++) i,
    ].firstWhere((i) => !(events.any((e) => e['type'] == _steps[i].$1) || i == 0 || rank >= i), orElse: () => -1);
    final open = const ['SENT', 'OPENED', 'VERIFIED'].contains(a['status']);
    return Column(
      children: [
        for (var i = 0; i < _steps.length; i++)
          Builder(
            builder: (_) {
              final ev = events.where((e) => e['type'] == _steps[i].$1).firstOrNull;
              final done = ev != null || i == 0 || rank >= i;
              final next = open && i == nextIdx;
              final at = ev?['createdAt'] ?? (i == 0 ? a['createdAt'] : null);
              return IntrinsicHeight(
                child: Row(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Column(
                      children: [
                        Container(
                          width: 24,
                          height: 24,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: done ? const Color(0xFF16A34A) : Colors.white,
                            border: Border.all(
                              color: done ? const Color(0xFF16A34A) : (next ? zoltan : const Color(0xFFD0D5DD)),
                              width: 2,
                            ),
                          ),
                          child: done ? const Icon(Icons.check, size: 14, color: Colors.white) : null,
                        ),
                        if (i < _steps.length - 1)
                          Expanded(child: Container(width: 2, color: done ? const Color(0xFFBBE5CC) : border)),
                      ],
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.only(bottom: 14),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              _steps[i].$2,
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w600,
                                color: done ? ink : (next ? zoltan700 : slate500),
                              ),
                            ),
                            Text(
                              done
                                  ? (at != null ? fmtDate(at) : 'Done')
                                  : (next ? 'Waiting for the customer' : 'Not yet'),
                              style: const TextStyle(fontSize: 13, color: slate500),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
      ],
    );
  }

  Widget _docButton(String label, String which) => OutlinedButton(
    style: OutlinedButton.styleFrom(
      foregroundColor: ink,
      side: const BorderSide(color: border),
      alignment: Alignment.centerLeft,
      padding: const EdgeInsets.symmetric(horizontal: 14),
    ),
    onPressed: () => _viewPdf(which),
    child: Row(
      children: [
        Icon(Icons.picture_as_pdf_outlined, color: which == 'signed' ? zoltan700 : slate600),
        const SizedBox(width: 12),
        Expanded(
          child: Text(label, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600)),
        ),
        const Icon(Icons.chevron_right, color: slate500),
      ],
    ),
  );

  Future<void> _viewPdf(String which) async {
    try {
      final r = await StaffApi.i.call('GET', '/agreements/${widget.id}/pdf-url?which=$which') as Map;
      if (!mounted) return;
      await Navigator.push(
        context,
        MaterialPageRoute(
          builder: (_) => admin(
            Scaffold(
              appBar: AppBar(title: Text('${which[0].toUpperCase()}${which.substring(1)} PDF')),
              body: PdfViewer.uri(Uri.parse('${r['url']}')),
            ),
          ),
        ),
      );
    } catch (e) {
      if (mounted) setState(() => _err = _msg(e));
    }
  }

  Future<void> _confirmResend() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Send a new link?'),
        content: const Text('The customer gets a fresh link. The old link stops working.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Go back')),
          TextButton(onPressed: () => Navigator.pop(c, true), child: const Text('Send new link')),
        ],
      ),
    );
    if (ok == true) await _act('POST', '/resend');
  }

  Future<void> _confirmCancel() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('Cancel this agreement?'),
        content: const Text('The customer’s link will stop working. This cannot be undone.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('Keep')),
          TextButton(
            style: TextButton.styleFrom(foregroundColor: danger),
            onPressed: () => Navigator.pop(c, true),
            child: const Text('Cancel agreement'),
          ),
        ],
      ),
    );
    if (ok == true) await _act('POST', '/cancel', body: {}, done: 'Agreement cancelled.');
  }
}

class TemplatesTab extends StatefulWidget {
  const TemplatesTab({super.key});
  @override
  State<TemplatesTab> createState() => _TemplatesTabState();
}

class _TemplatesTabState extends State<TemplatesTab> {
  late Future<List> _f = _load();
  Future<List> _load() => StaffApi.i.call('GET', '/templates?all=1').then((r) => r as List);

  Future<void> _toggle(Map t, bool v) async {
    try {
      await StaffApi.i.call('PATCH', '/templates/${t['id']}', body: {'active': v});
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(_msg(e))));
    }
    setState(() {
      _f = _load();
    });
  }

  @override
  Widget build(BuildContext context) => Column(
    children: [
      const TabHeader('Templates', subtitle: 'Which agreement forms staff can use.'),
      Expanded(
        child: FutureBuilder<List>(
          future: _f,
          builder: (c, s) {
            if (s.connectionState != ConnectionState.done) return const Center(child: CircularProgressIndicator());
            if (s.hasError) return Center(child: ErrorText(_msg(s.error!)));
            return ListView(
              padding: const EdgeInsets.all(16),
              children: [
                for (final t in s.data!.cast<Map>())
                  _readable(
                    Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: AdminCard(
                        padding: 4,
                        children: [
                          SwitchListTile(
                            contentPadding: const EdgeInsets.symmetric(horizontal: 12),
                            title: Text(
                              '${t['name']}',
                              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: ink),
                            ),
                            subtitle: Text(
                              'Version ${t['version']} · ${t['active'] == true ? 'In use' : 'Retired'}',
                              style: const TextStyle(color: slate500),
                            ),
                            value: t['active'] == true,
                            onChanged: (v) => _toggle(t, v),
                          ),
                        ],
                      ),
                    ),
                  ),
                _readable(
                  const Padding(
                    padding: EdgeInsets.fromLTRB(4, 6, 4, 0),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(Icons.info_outline, size: 18, color: slate500),
                        SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'To change the wording, edit the template in the web console. Each save becomes a new version.',
                            style: TextStyle(color: slate500, height: 1.4),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      ),
    ],
  );
}

class SettingsTab extends StatefulWidget {
  const SettingsTab({super.key, required this.me});
  final Map<String, dynamic> me;
  @override
  State<SettingsTab> createState() => _SettingsTabState();
}

class _SettingsTabState extends State<SettingsTab> {
  final _url = TextEditingController(text: Config.baseUrl);

  Future<void> _out() async {
    await StaffApi.i.logout().catchError((_) {});
    if (mounted) Navigator.popUntil(context, (r) => r.isFirst);
  }

  @override
  Widget build(BuildContext context) {
    final me = widget.me;
    final isAdmin = me['role'] == 'ADMIN';
    return Column(
      children: [
        const TabHeader('Settings'),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              for (final w in [
                AdminCard(
                  children: [
                    Row(
                      children: [
                        Initials('${me['name']}', size: 52),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                '${me['name']}',
                                style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w700, color: ink),
                              ),
                              Text('${me['email'] ?? ''}', style: const TextStyle(color: slate500)),
                            ],
                          ),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 3),
                          decoration: BoxDecoration(
                            color: isAdmin ? ink : const Color(0xFFF1F5F9),
                            borderRadius: BorderRadius.circular(99),
                          ),
                          child: Text(
                            isAdmin ? 'Admin' : 'Staff',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: isAdmin ? Colors.white : ink,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
                AdminCard(
                  title: 'Server',
                  subtitle: 'Only change this if your admin asks you to.',
                  children: [
                    TextField(
                      controller: _url,
                      keyboardType: TextInputType.url,
                      autocorrect: false,
                      style: const TextStyle(fontFamily: 'monospace', fontSize: 14),
                      decoration: const InputDecoration(
                        labelText: 'Server address',
                        hintText: 'https://api-sign.zoltanvisa.com',
                      ),
                    ),
                    gap(12),
                    FilledButton(
                      style: FilledButton.styleFrom(backgroundColor: ink),
                      onPressed: () async {
                        await Config.setBaseUrl(_url.text);
                        if (context.mounted) {
                          ScaffoldMessenger.of(
                            context,
                          ).showSnackBar(const SnackBar(content: Text('Saved. Sign in again to use the new server.')));
                        }
                      },
                      child: const Text('Save'),
                    ),
                  ],
                ),
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(
                    foregroundColor: danger,
                    side: const BorderSide(color: Color(0xFFFCA5A5)),
                    backgroundColor: Colors.white,
                  ),
                  onPressed: _out,
                  icon: const Icon(Icons.logout),
                  label: const Text('Sign out'),
                ),
              ])
                _readable(Padding(padding: const EdgeInsets.only(bottom: 14), child: w)),
            ],
          ),
        ),
      ],
    );
  }
}
