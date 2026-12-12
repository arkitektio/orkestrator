import { useDialogError } from "@/core/dialogs/DialogError";
import { useDialog } from "@/core/dialogs/registry";
import { useDialogSubmit } from "@/core/dialogs/useDialogSubmit";
import { GraphQLSearchField } from "@/core/forms/GraphQLSearchField";
import { Button } from "@/core/ui/button";
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/core/ui/dialog";
import { Form } from "@/core/ui/form";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "@/core/notify";
import {
  CategoryDeletionFragment,
  ListCategoriesDocument,
  useDeleteCategoryMutation,
  useListBankTrashesLazyQuery,
  useRestoreBankTrashMutation,
  useSearchCategoriesLazyQuery,
} from "../api/graphql";
import { asBankError, reportBankErrorAs } from "../errors";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/**
 * Trash a category after showing what goes with it (a dry run): its
 * subcategories, rules and budgets go along; its transactions move to
 * `reassignTo` now, or go back to rules and suggestions once purged. The
 * toast's Undo restores the trashing.
 */
export const DeleteCategoryForm = (props: { id: string; name?: string }) => {
  const { closeDialog } = useDialog();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchCategories] = useSearchCategoriesLazyQuery();
  const [preview, setPreview] = useState<CategoryDeletionFragment | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const { report } = useDialogError();
  const [previewDelete] = useDeleteCategoryMutation();
  const [deleteCategory, { loading }] = useDeleteCategoryMutation({
    refetchQueries: [ListCategoriesDocument],
    update: (cache) => {
      cache.evict({ id: cache.identify({ __typename: "Category", id: props.id }) });
      cache.gc();
    },
  });
  const [findTrash] = useListBankTrashesLazyQuery({ fetchPolicy: "network-only" });
  const [restoreTrash] = useRestoreBankTrashMutation({ refetchQueries: [ListCategoriesDocument] });
  // The delete returns no trashing: find the one holding this category.
  const restore = async () => {
    const { data } = await findTrash();
    const trash = data?.trashes.find((t) => t.rootId === props.id && t.rootModel.endsWith(".Category"));
    if (!trash) throw new Error("It is no longer in the trash");
    await restoreTrash({ variables: { id: trash.id } });
  };
  const form = useForm<{ reassignTo: string | null }>({ defaultValues: { reassignTo: null } });

  useEffect(() => {
    previewDelete({ variables: { id: props.id, dryRun: true } })
      .then((r) => setPreview(r.data?.deleteCategory ?? null))
      .catch((e) => {
        setCheckFailed(true);
        report(asBankError(e), "Couldn't check the category");
      });
  }, [props.id]);

  // The list drops it in place; the toast carries its Undo.
  const { submit } = useDialogSubmit(
    ({ reassignTo }: { reassignTo: string | null }) =>
      deleteCategory({ variables: { id: props.id, reassignTo: reassignTo || null } }).catch((e) =>
        Promise.reject(asBankError(e)),
      ),
    {
      errorTitle: "Couldn't delete the category",
      onSuccess: () => {
        toast.success("Category moved to the trash", {
          action: {
            label: "Undo",
            onClick: () =>
              restore()
                .then(() => toast.success("Category restored"))
                .catch(reportBankErrorAs("Couldn't restore the category")),
          },
        });
        if (location.pathname.includes(`/categories/${props.id}`)) navigate("/bank/categories");
      },
    },
  );

  const children = preview ? preview.categories - 1 : 0;
  const goes = preview
    ? [
        children > 0 && (children === 1 ? "1 subcategory" : `${children} subcategories`),
        preview.rules > 0 && plural(preview.rules, "rule"),
        preview.budgets > 0 && plural(preview.budgets, "budget"),
      ].filter(Boolean)
    : [];

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(submit)} className="flex flex-col gap-4">
        <DialogHeader>
          <DialogTitle>Delete {props.name ? `"${props.name}"` : "category"}</DialogTitle>
          <DialogDescription>
            {!preview
              ? checkFailed
                ? "Couldn't check what depends on it."
                : "Checking what depends on it…"
              : `${goes.length > 0 ? `Its ${goes.join(", ")} go along. ` : ""}It moves to the trash and can be restored until purged.`}
          </DialogDescription>
        </DialogHeader>
        {preview && preview.transactions > 0 && (
          <GraphQLSearchField
            name="reassignTo"
            label={`Move its ${plural(preview.transactions, "transaction")} to`}
            searchQuery={searchCategories}
            description="Leave empty to hand them back to rules and suggestions once the trash is purged."
          />
        )}
        {preview && preview.dismissedBaseKeys.length > 0 && (
          <p className="text-xs text-muted-foreground">
            A default category: it is not added back with the defaults while in the trash.
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="ghost" onClick={closeDialog}>
            Cancel
          </Button>
          <Button type="submit" variant="destructive" disabled={!preview || loading}>
            {loading ? "Deleting..." : "Delete"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
};
