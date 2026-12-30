import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useEffect, useState, type ChangeEvent } from "react";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { getMySession } from "../../api/creator";
import { errorMessage, isNotFound } from "../../api/errors";
import { saveSession } from "../../api/sessions";
import type { CreatorSession } from "../../api/types";
import { Button } from "../../components/ui/Button";
import { buttonClass } from "../../components/ui/buttonClass";
import { ErrorState, PageLoader } from "../../components/ui/feedback";
import { Field } from "../../components/ui/Field";
import { useAsync } from "../../hooks/useAsync";
import { useTitle } from "../../hooks/useTitle";
import { CATEGORIES } from "../../lib/categories";
import { applyServerErrors, IMAGE_TYPES, imageProblem } from "../../lib/forms";
import { timeZoneName, toLocalInput } from "../../lib/format";
import { NotFound } from "../NotFound";
import { sessionSchema, type SessionValues } from "./sessionSchema";

export function NewSession() {
  useTitle("New session");
  return <SessionForm />;
}

export function EditSession() {
  useTitle("Edit session");
  const { id = "" } = useParams();
  const load = useCallback(() => getMySession(id), [id]);
  const { data, error, reload } = useAsync(load);
  if (isNotFound(error)) return <NotFound what="session" />;
  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );
  }
  return data ? <SessionForm session={data} /> : <PageLoader />;
}

function SessionForm({ session }: { session?: CreatorSession }) {
  const navigate = useNavigate();
  // undefined: unchanged, null: removed, File: replaced
  const [cover, setCover] = useState<File | null | undefined>();
  const [preview, setPreview] = useState(session?.cover_image ?? null);
  const { register, handleSubmit, setError, formState } = useForm<SessionValues>({
    resolver: zodResolver(sessionSchema),
    defaultValues: session
      ? {
          title: session.title,
          description: session.description,
          category: session.category,
          price: Number(session.price),
          starts_at: toLocalInput(session.starts_at),
          duration_minutes: session.duration_minutes,
          capacity: session.capacity,
          status: session.status,
          meeting_url: session.meeting_url,
        }
      : {
          title: "",
          description: "",
          category: "",
          price: 0,
          starts_at: "",
          duration_minutes: 60,
          capacity: 10,
          status: "open",
          meeting_url: "",
        },
  });
  const { errors, isSubmitting } = formState;

  useEffect(
    () => () => {
      if (preview?.startsWith("blob:")) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const pickCover = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const problem = imageProblem(file);
    if (problem) return void toast.error(problem);
    setCover(file);
    setPreview(URL.createObjectURL(file));
  };

  const removeCover = () => {
    setCover(session?.cover_image ? null : undefined);
    setPreview(null);
  };

  const submit = handleSubmit(async (values) => {
    // An untouched start keeps its exact original value (the input drops seconds).
    const untouched = session && values.starts_at === toLocalInput(session.starts_at);
    const input = {
      ...values,
      starts_at: untouched ? session.starts_at : new Date(values.starts_at).toISOString(),
    };
    try {
      await saveSession(input, cover, session && String(session.id));
      toast.success(session ? "Changes saved." : "Session created.");
      navigate("/creator");
    } catch (error) {
      if (applyServerErrors(error, values, setError)) toast.error("Check the highlighted fields.");
      else toast.error(errorMessage(error));
    }
  });

  return (
    <div className="mx-auto max-w-3xl px-4 py-10">
      <h1 className="mb-8 text-3xl">{session ? "Edit session" : "New session"}</h1>
      <form onSubmit={submit} noValidate className="space-y-6 rounded-2xl border border-line bg-white p-6 sm:p-8">
        <Field label="Title" error={errors.title?.message}>
          {(props) => (
            <input {...props} {...register("title")} placeholder="Morning breathwork for beginners" />
          )}
        </Field>
        <Field
          label="Description"
          hint="What will people do, and what should they bring?"
          error={errors.description?.message}
        >
          {(props) => <textarea {...props} {...register("description")} rows={6} />}
        </Field>

        <div className="grid gap-6 sm:grid-cols-2">
          <Field label="Category" error={errors.category?.message}>
            {(props) => (
              <select {...props} {...register("category")}>
                <option value="" disabled>
                  Choose one
                </option>
                {CATEGORIES.map((category) => (
                  <option key={category.value} value={category.value}>
                    {category.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <Field label="Price (₹)" hint="0 makes it free." error={errors.price?.message}>
            {(props) => (
              <input
                {...props}
                {...register("price", { valueAsNumber: true })}
                type="number"
                inputMode="decimal"
                min={0}
                step="0.01"
              />
            )}
          </Field>
          <Field
            label="Starts at"
            hint={
              session?.booked_count
                ? "People have booked this time. Tell them if you change it."
                : `Your time zone: ${timeZoneName()}`
            }
            error={errors.starts_at?.message}
          >
            {(props) => <input {...props} {...register("starts_at")} type="datetime-local" />}
          </Field>
          <Field label="Length (minutes)" error={errors.duration_minutes?.message}>
            {(props) => (
              <input
                {...props}
                {...register("duration_minutes", { valueAsNumber: true })}
                type="number"
                inputMode="numeric"
                min={10}
              />
            )}
          </Field>
          <Field label="Seats" error={errors.capacity?.message}>
            {(props) => (
              <input
                {...props}
                {...register("capacity", { valueAsNumber: true })}
                type="number"
                inputMode="numeric"
                min={1}
              />
            )}
          </Field>
          <Field label="Availability" error={errors.status?.message}>
            {(props) => (
              <select {...props} {...register("status")}>
                <option value="open">Open for booking</option>
                <option value="closed">Listed, bookings closed</option>
                <option value="draft">Draft (hidden)</option>
              </select>
            )}
          </Field>
        </div>

        <Field
          label="Meeting link (optional)"
          hint="Only people who booked can see it."
          error={errors.meeting_url?.message}
        >
          {(props) => (
            <input {...props} {...register("meeting_url")} type="url" placeholder="https://meet.google.com/…" />
          )}
        </Field>

        <div>
          <p className="mb-1.5 text-sm font-semibold">Cover image (optional)</p>
          {preview && (
            <img src={preview} alt="Cover preview" className="mb-3 aspect-[8/5] w-64 rounded-xl object-cover" />
          )}
          <div className="flex flex-wrap items-center gap-2">
            <label className={`${buttonClass("outline", true)} cursor-pointer focus-within:outline-2`}>
              {preview ? "Replace image" : "Upload image"}
              <input type="file" accept={IMAGE_TYPES.join(",")} onChange={pickCover} className="sr-only" />
            </label>
            {preview && (
              <Button variant="ghost" small onClick={removeCover}>
                Remove
              </Button>
            )}
          </div>
          <p className="mt-1.5 text-sm text-muted">
            JPEG, PNG or WebP up to 5 MB. Without one, we draw a cover for the category.
          </p>
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-line pt-6">
          <Link to="/creator" className={buttonClass("outline")}>
            Discard
          </Link>
          <Button type="submit" busy={isSubmitting}>
            {session ? "Save changes" : "Create session"}
          </Button>
        </div>
      </form>
    </div>
  );
}
