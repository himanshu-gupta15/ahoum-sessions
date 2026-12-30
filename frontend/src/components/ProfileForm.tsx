import { zodResolver } from "@hookform/resolvers/zod";
import { useRef, useState, type ChangeEvent } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { errorMessage } from "../api/errors";
import { updateProfile, uploadAvatar } from "../api/profile";
import type { Profile } from "../api/types";
import { useAuth } from "../hooks/useAuth";
import { applyServerErrors, IMAGE_TYPES, imageProblem } from "../lib/forms";
import { Avatar } from "./ui/Avatar";
import { Button } from "./ui/Button";
import { Field } from "./ui/Field";

const schema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(120, "Use at most 120 characters."),
  bio: z.string().trim().max(300, "Use at most 300 characters."),
});
type Values = z.infer<typeof schema>;

export function ProfileForm() {
  const { user, setUser } = useAuth();
  const picker = useRef<HTMLInputElement>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const profile = user!;
  const { register, handleSubmit, reset, setError, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: profile.name, bio: profile.bio },
  });

  const save = handleSubmit(async (values) => {
    try {
      const updated = await updateProfile(values);
      setUser(updated);
      reset({ name: updated.name, bio: updated.bio });
      toast.success("Profile saved.");
    } catch (error) {
      if (!applyServerErrors(error, values, setError)) toast.error(errorMessage(error));
    }
  });

  const changeAvatar = async (request: Promise<Profile>, message: string) => {
    setAvatarBusy(true);
    try {
      setUser(await request);
      toast.success(message);
    } catch (error) {
      toast.error(errorMessage(error));
    } finally {
      setAvatarBusy(false);
    }
  };

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ""; // Lets the same file be picked again.
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) toast.error(problem);
    else void changeAvatar(uploadAvatar(file), "Photo updated.");
  };

  const hasUpload = profile.avatar_url?.startsWith("/media/");

  return (
    <div className="max-w-xl rounded-2xl border border-line bg-white p-6">
      <div className="mb-8 flex flex-wrap items-center gap-5">
        <Avatar name={profile.name} url={profile.avatar_url} className="size-20 text-2xl" />
        <div className="flex flex-wrap gap-2">
          <input
            ref={picker}
            type="file"
            accept={IMAGE_TYPES.join(",")}
            onChange={handleFile}
            aria-label="Profile photo"
            className="hidden"
          />
          <Button variant="outline" small busy={avatarBusy} onClick={() => picker.current?.click()}>
            Change photo
          </Button>
          {hasUpload && (
            <Button
              variant="ghost"
              small
              disabled={avatarBusy}
              onClick={() => changeAvatar(updateProfile({ avatar: null }), "Photo removed.")}
            >
              Remove
            </Button>
          )}
        </div>
      </div>
      <form onSubmit={save} noValidate className="space-y-5">
        <Field label="Name" error={formState.errors.name?.message}>
          {(props) => <input {...props} {...register("name")} autoComplete="name" />}
        </Field>
        <Field
          label="Bio"
          hint="Shown on your sessions if you teach."
          error={formState.errors.bio?.message}
        >
          {(props) => <textarea {...props} {...register("bio")} rows={3} />}
        </Field>
        <dl className="space-y-2 rounded-lg bg-mist px-4 py-3">
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Email</dt>
            <dd className="truncate font-semibold">{profile.email}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-muted">Account type</dt>
            <dd className="font-semibold">{profile.role === "creator" ? "Creator" : "User"}</dd>
          </div>
        </dl>
        <Button type="submit" busy={formState.isSubmitting} disabled={!formState.isDirty}>
          Save changes
        </Button>
      </form>
    </div>
  );
}
