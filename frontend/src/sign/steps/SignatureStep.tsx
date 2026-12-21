import { LEGAL_TEXT } from '../../shared/index';
import { useEffect, useRef, useState } from 'react';
import SignaturePad from 'signature_pad';
import { copy } from '../copy';
import { Card, Checkbox, ErrorText, PrimaryButton } from '../ui';

export function SignatureStep({
  isSatisfaction = false,
  initialPassportNumber,
  initialPlace,
  onSubmit,
}: {
  isSatisfaction?: boolean;
  initialPassportNumber?: string | null;
  initialPlace?: string | null;
  onSubmit: (v: {
    typedName: string;
    signaturePng: string;
    declarations: true[];
    passportNumber?: string;
    place?: string;
  }) => Promise<void>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const padRef = useRef<SignaturePad | null>(null);
  const [typedName, setTypedName] = useState('');
  const [passportNumber, setPassportNumber] = useState(initialPassportNumber ?? '');
  const [place, setPlace] = useState(initialPlace ?? '');
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const canvas = canvasRef.current!;
    const pad = new SignaturePad(canvas, { minWidth: 1, maxWidth: 2.5, penColor: '#0b1f4d' });
    padRef.current = pad;
    // Match the canvas to its CSS size at device resolution, or strokes land in the wrong place.
    const resize = () => {
      const ratio = Math.max(window.devicePixelRatio || 1, 1);
      const data = pad.toData();
      canvas.width = canvas.offsetWidth * ratio;
      canvas.height = canvas.offsetHeight * ratio;
      canvas.getContext('2d')!.scale(ratio, ratio);
      pad.clear();
      pad.fromData(data);
    };
    resize();
    window.addEventListener('resize', resize);
    return () => {
      window.removeEventListener('resize', resize);
      pad.off();
    };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const pad = padRef.current!;
    if (typedName.trim().length < 2) return setError(copy.sign.needName);
    if (pad.isEmpty()) return setError(copy.sign.needSignature);
    if (!agreed)
      return setError(
        isSatisfaction ? copy.sign.needSatisfactionDeclarations : copy.sign.needDeclarations,
      );
    setBusy(true);
    setError('');
    try {
      const decls = isSatisfaction ? LEGAL_TEXT.satisfactionDeclarations : LEGAL_TEXT.declarations;
      await onSubmit({
        typedName: typedName.trim(),
        signaturePng: pad.toDataURL('image/png'),
        declarations: decls.map(() => true as const),
        ...(isSatisfaction && {
          passportNumber: passportNumber.trim() || undefined,
          place: place.trim() || undefined,
        }),
      });
    } catch (err) {
      setError((err as Error).message || copy.common.genericError);
      setBusy(false);
    }
  }

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4" noValidate>
        <h1 className="text-2xl font-semibold">
          {isSatisfaction ? copy.sign.satisfactionTitle : copy.sign.title}
        </h1>
        <Checkbox id="agree-sign" checked={agreed} onChange={setAgreed}>
          {isSatisfaction ? copy.sign.satisfactionAgree : copy.sign.agree}
        </Checkbox>
        <p className="text-slate-700">
          {isSatisfaction ? LEGAL_TEXT.satisfactionSignatureNotice : LEGAL_TEXT.signatureNotice}
        </p>
        <div>
          <label htmlFor="typedName" className="block font-medium">
            {copy.sign.nameLabel}
          </label>
          <input
            id="typedName"
            value={typedName}
            onChange={(e) => setTypedName(e.target.value)}
            autoComplete="name"
            className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 text-lg"
          />
        </div>
        {isSatisfaction && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="passportNumber" className="block font-medium">
                {copy.sign.passportLabel}
              </label>
              <input
                id="passportNumber"
                value={passportNumber}
                onChange={(e) => setPassportNumber(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 text-base"
              />
            </div>
            <div>
              <label htmlFor="place" className="block font-medium">
                {copy.sign.placeLabel}
              </label>
              <input
                id="place"
                value={place}
                onChange={(e) => setPlace(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 px-4 py-3 text-base"
              />
            </div>
          </div>
        )}
        <div>
          <div className="flex items-end justify-between">
            <span id="pad-label" className="font-medium">
              {copy.sign.padLabel}
            </span>
            <button
              type="button"
              onClick={() => padRef.current?.clear()}
              className="px-2 py-1 text-brand-600 underline"
            >
              {copy.sign.clear}
            </button>
          </div>
          <p className="text-sm text-slate-600">{copy.sign.padHint}</p>
          <canvas
            ref={canvasRef}
            aria-labelledby="pad-label"
            className="mt-1 h-48 w-full touch-none rounded-xl border-2 border-dashed border-slate-400 bg-white"
          />
        </div>
        <ErrorText>{error}</ErrorText>
        <PrimaryButton type="submit" disabled={busy}>
          {busy
            ? copy.sign.submitting
            : isSatisfaction
              ? copy.sign.satisfactionSubmit
              : copy.sign.submit}
        </PrimaryButton>
      </form>
    </Card>
  );
}
