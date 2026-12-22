import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { getAdminPlayerPhotoFn } from "@/lib/admin-player.functions";

export function AdminKycPhoto({ playerId, fileId, index }: { playerId: string; fileId: string; index: number }) {
  const fetchPhoto = useServerFn(getAdminPlayerPhotoFn);
  const photo = useMutation({ mutationFn: fetchPhoto, gcTime: 0 });
  return <div className="mt-3">
    <Button type="button" variant="outline" disabled={photo.isPending} onClick={() => photo.mutate({ data: { playerId, fileId } })}>View KYC photo {index + 1}</Button>
    {photo.error && <p role="alert" className="mt-2 text-sm text-destructive">{photo.error.message}</p>}
    {photo.data && <img src={photo.data} alt={`KYC document ${index + 1}`} width={480} height={360} loading="lazy" className="mt-3 aspect-[4/3] w-full max-w-md rounded-xl border border-border object-contain" />}
  </div>;
}
