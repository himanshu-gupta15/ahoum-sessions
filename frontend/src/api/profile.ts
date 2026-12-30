import { api } from "./client";
import type { Profile } from "./types";

export const updateProfile = (changes: { name?: string; bio?: string; avatar?: null }) =>
  api.patch<Profile>("/profile/", changes).then((r) => r.data);

export function uploadAvatar(file: File) {
  const form = new FormData();
  form.append("avatar", file);
  return api.patch<Profile>("/profile/", form).then((r) => r.data);
}

export const becomeCreator = () =>
  api.post<Profile>("/profile/become-creator/").then((r) => r.data);
