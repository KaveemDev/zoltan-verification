import 'package:flutter/material.dart';
import 'package:pdfrx/pdfrx.dart';

import '../api.dart';
import '../legal.dart';
import '../ui.dart';

class ReadStep extends StatefulWidget {
  const ReadStep({
    super.key,
    required this.doc,
    required this.business,
    required this.onDone,
    this.fullScreen = false,
    this.onFullScreenChanged,
  });
  final Map<String, dynamic> doc;
  final String business;
  final Future<void> Function(Map<String, dynamic>) onDone;
  final bool fullScreen;
  final ValueChanged<bool>? onFullScreenChanged;
  @override
  State<ReadStep> createState() => _ReadStepState();
}

class _ReadStepState extends State<ReadStep> {
  int _total = 0, _seen = 1;
  bool _agree = false, _busy = false;
  String _err = '';
  final _start = DateTime.now();
  final _pdfKey = GlobalKey();

  Future<void> _go() async {
    setState(() {
      _busy = true;
      _err = '';
    });
    try {
      await widget.onDone({
        'pagesViewed': _seen,
        'totalPages': _total,
        'secondsOnPage': DateTime.now().difference(_start).inSeconds.clamp(0, 86400),
      });
    } on ApiError catch (e) {
      _err = e.message;
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final readAll = _total > 0 && _seen >= _total;
    final fs = widget.fullScreen;
    return Column(
      children: [
        if (fs)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
            decoration: const BoxDecoration(
              color: Colors.white,
              border: Border(bottom: BorderSide(color: line)),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Text(
                    _total > 0 ? 'Page $_seen of $_total' : 'Loading…',
                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: ink),
                  ),
                ),
                OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(minimumSize: const Size(0, 42)),
                  onPressed: () => widget.onFullScreenChanged?.call(false),
                  icon: const Icon(Icons.fullscreen_exit),
                  label: const Text('Exit full screen'),
                ),
              ],
            ),
          )
        else
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    const Expanded(child: H1('Read your agreement')),
                    if (widget.onFullScreenChanged != null)
                      OutlinedButton.icon(
                        style: OutlinedButton.styleFrom(minimumSize: const Size(0, 42)),
                        onPressed: () => widget.onFullScreenChanged?.call(true),
                        icon: const Icon(Icons.fullscreen),
                        label: const Text('Full screen'),
                      ),
                  ],
                ),
                gap(10),
                // "In short" box, as on the website.
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: brand.withValues(alpha: 0.07),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Text(
                        'In short',
                        style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: ink),
                      ),
                      for (final s in [
                        'You are asking ${widget.business} to help with your '
                            '${formatPackage(widget.doc['packageType'], widget.doc['customService'])} application for ${widget.doc['destination']}.',
                        'Visa approval is decided by the authorities and is not guaranteed.',
                      ])
                        Padding(
                          padding: const EdgeInsets.only(top: 4),
                          child: Text('•  $s', style: const TextStyle(fontSize: 15, height: 1.35, color: ink)),
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        Expanded(
          child: Container(
            margin: EdgeInsets.all(fs ? 8 : 20),
            clipBehavior: Clip.antiAlias,
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(fs ? 8 : 16)),
            child: widget.doc['pdfUrl'] is! String
                ? const Center(child: ErrorText('We could not load the agreement. Please ask our staff for help.'))
                : PdfViewer.uri(
                    Uri.parse(widget.doc['pdfUrl']),
                    key: _pdfKey,
                    params: PdfViewerParams(
                      onViewerReady: (d, _) => setState(() => _total = d.pages.length),
                      onPageChanged: (p) {
                        if (p != null && p > _seen) setState(() => _seen = p);
                      },
                    ),
                  ),
          ),
        ),
        if (!fs)
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 0, 20, 20),
            child: Column(
              children: [
                Body(
                  readAll ? 'Read $_seen of $_total pages' : 'Scroll to the end of the agreement to continue.',
                  muted: true,
                ),
                if (_err.isNotEmpty) ErrorText(_err),
                CheckboxListTile(
                  value: _agree,
                  onChanged: readAll ? (v) => setState(() => _agree = v ?? false) : null,
                  title: const Text(agreementConsent),
                  controlAffinity: ListTileControlAffinity.leading,
                  contentPadding: EdgeInsets.zero,
                ),
                FilledButton(
                  onPressed: readAll && _agree && !_busy ? _go : null,
                  child: Busy(busy: _busy, label: 'Continue'),
                ),
              ],
            ),
          ),
      ],
    );
  }
}
