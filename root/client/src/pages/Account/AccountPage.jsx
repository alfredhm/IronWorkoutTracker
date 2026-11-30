import { useDisclosure, useToast } from "@chakra-ui/react";
import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import AccountOverview from "./components/AccountOverview";
import DeleteAccountDialog from "./components/DeleteAccountDialog";
import FeedbackModal from "./components/FeedbackModal";
import ProfileModal from "./components/ProfileModal";
import useAccountActions from "./hooks/useAccountActions";
import useAccountFeedback from "./hooks/useAccountFeedback";
import useAccountProfile from "./hooks/useAccountProfile";
import {
  getRecommendationSignature,
  getRecommendationWeekKey,
} from "../../resources/trainingRecommendations";

const AccountPage = ({ dashboardRefresh }) => {
  const toast = useToast();
  const profileModal = useDisclosure();
  const feedbackModal = useDisclosure();
  const deleteDialog = useDisclosure();

  const profile = useAccountProfile(dashboardRefresh, profileModal.onClose);
  const actions = useAccountActions();
  const feedback = useAccountFeedback(
    profile.profileValues.email,
    feedbackModal.onClose,
  );
  const location = useLocation();
  const uid = location.state?.uid;
  const recommendationSignature = getRecommendationSignature(
    profile.trainingInsights || {},
  );

  // Compare each week's recommendation snapshot and show one dismissible toast
  // only when the recommendation subjects differ from the prior week.
  useEffect(() => {
    if (
      !uid ||
      profile.trainingInsightsLoading ||
      profile.trainingInsightsError ||
      !profile.trainingInsights
    ) {
      return;
    }

    const storageKey = `ironWorkoutRecommendations:${uid}`;
    const weekKey = getRecommendationWeekKey();
    const hasRecommendations =
      profile.trainingInsights.deficits.length > 0 ||
      profile.trainingInsights.plateaus.length > 0;
    try {
      const previous = JSON.parse(localStorage.getItem(storageKey) || "null");
      const changed = previous?.signature !== recommendationSignature;
      const isNewWeek = previous?.week !== weekKey;
      // Persist one snapshot per user per calendar week to avoid repeat alerts.
      if (
        (!previous && hasRecommendations) ||
        (previous && isNewWeek && changed)
      ) {
        const items = [
          ...profile.trainingInsights.deficits
            .slice(0, 2)
            .map(({ category }) => `${category} weekly sets`),
          ...profile.trainingInsights.plateaus
            .slice(0, 2)
            .map(({ name }) => `${name} plateau`),
        ];
        toast({
          title: "Your weekly training recommendations changed",
          description: items.length
            ? items.join(" · ")
            : "Your recent training no longer has flagged gaps or plateaus.",
          status: "info",
          duration: 10000,
          isClosable: true,
          position: "top",
        });
      }
      if (!previous || isNewWeek) {
        localStorage.setItem(
          storageKey,
          JSON.stringify({ week: weekKey, signature: recommendationSignature }),
        );
      }
    } catch (error) {
      console.error("Unable to save weekly recommendation state:", error);
    }
  }, [
    profile.trainingInsights,
    profile.trainingInsightsError,
    profile.trainingInsightsLoading,
    recommendationSignature,
    toast,
    uid,
  ]);

  return (
    <>
      <AccountOverview
        bodyStats={profile.bodyStats}
        email={profile.profileValues.email}
        profileLoadError={profile.profileLoadError}
        trainingInsights={profile.trainingInsights}
        trainingInsightsError={profile.trainingInsightsError}
        trainingInsightsLoading={profile.trainingInsightsLoading}
        onEditProfile={profileModal.onOpen}
        onSendFeedback={feedbackModal.onOpen}
      />
      <ProfileModal
        formik={profile.profileFormik}
        isOpen={profileModal.isOpen}
        onClose={profileModal.onClose}
        onLogout={actions.logOut}
        onDelete={deleteDialog.onOpen}
        isSaving={profile.profileFormik.isSubmitting}
        profileLoadError={profile.profileLoadError}
        profileSubmitError={profile.profileSubmitError}
        profileUpdateSuccess={profile.profileUpdateSuccess}
      />
      <DeleteAccountDialog
        cancelRef={actions.cancelDeleteRef}
        error={actions.deleteAccountError}
        isDeleting={actions.isDeletingAccount}
        isOpen={deleteDialog.isOpen}
        onClose={deleteDialog.onClose}
        onDelete={actions.handleDeleteAccount}
      />
      <FeedbackModal
        feedbackError={feedback.feedbackError}
        formik={feedback.formik}
        handleClose={feedback.handleClose}
        isOpen={feedbackModal.isOpen}
        isSending={feedback.isSending}
        sent={feedback.sent}
      />
    </>
  );
};

export default AccountPage;
