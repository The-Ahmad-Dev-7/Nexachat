// import {
//   ActivityIndicator,
//   Alert,
//   Platform,
//   ScrollView,
//   StyleSheet,
//   Text,
//   TouchableOpacity,
//   View,
// } from "react-native";
// import React, { useEffect, useState } from "react";
// import Typos from "@/components/typos";
// import { colors, radius, spacingX, spacingY } from "@/constants/theme";
// import ScreenWrapper from "@/components/ScreenWrapper";
// import Header from "@/components/Header";
// import BackButton from "@/components/BackButton";
// import { VerticalScale } from "@/utils/styling";
// import Avatar from "@/components/Avatar";
// import * as Icon from "phosphor-react-native";
// import Input from "@/components/Input";
// import { useAuth } from "@/context/authcontext";
// import { UserDataProps } from "@/types";
// import Button from "@/components/Button";
// import { useRouter } from "expo-router";
// import { UpdatedProfile } from "@/socket/socketEvents";
// import * as ImagePicker from "expo-image-picker";
// import { ReadyToUploadFile } from "@/services/imageService";

// const ProfileModel = () => {
//   const { user, signOut, updateToken } = useAuth();
//   const router = useRouter();
//   const [loading, setisLoading] = useState(false);
//   const [userData, setUserData] = useState<UserDataProps>({
//     name: "",
//     email: "",
//     avatar: user?.avatar || null,
//   });
//   const OnSubmit = async () => {
//     const { name, avatar } = userData;

//     if (!name.trim()) {
//       Alert.alert("User", "Please Enter name first");
//       return;
//     }

//     const data = {
//       name,
//       avatar,
//     };

//     if (avatar && typeof avatar !== "string") {
//       setisLoading(true);
//       const res = await ReadyToUploadFile(avatar, "profiles");
//       if (res.success) {
//         data.avatar = res.data;
//       } else {
//         console.log("User", res.msg);
//         setisLoading(false);
//         return;
//       }
//     }

//     console.log("Sending:", data);
//     UpdatedProfile(data);

//     console.log("data", data);
//     return;
//   };

//   const ProcessOfProfileUpdating = (Res: any) => {
//     console.log("Got Response", Res);

//     setisLoading(false);

//     if (Res.success) {
//       updateToken(Res.data.token);

//       router.back();
//     } else {
//       Alert.alert("User", Res.msg);
//     }
//   };

//   useEffect(() => {
//     setUserData({
//       name: user?.name || "",
//       email: user?.email || "",
//       avatar: user?.avatar || null,
//     });
//   }, [user]);

//   useEffect(() => {
//     UpdatedProfile(ProcessOfProfileUpdating);
//     return () => {
//       UpdatedProfile(ProcessOfProfileUpdating, true);
//     };
//   }, []);

//   const PickImage = async () => {
//     // Ask for permission
//     const permissionResult =
//       await ImagePicker.requestMediaLibraryPermissionsAsync();

//     if (!permissionResult.granted) {
//       alert("Permission to access gallery is required!");
//       return;
//     }

//     // Open gallery
//     const result = await ImagePicker.launchImageLibraryAsync({
//       mediaTypes: ["images"],
//       // allowsEditing: true,
//       aspect: [1, 1],
//       quality: 1,
//     });
//     console.log(result);
//     if (!result.canceled) {
//       setUserData({ ...userData, avatar: result.assets[0] });
//     }
//   };

//   const handleLogout = async () => {
//     router.back();
//     await signOut();
//   };

//   const showConfirmationNotification = () => {
//     Alert.alert("Confirmation", "Are you sure to want to Logout ?", [
//       {
//         text: "Cancel",
//         onPress: () => console.log("cancel Logout "),
//         style: "cancel",
//       },
//       {
//         text: "Logout",
//         onPress: () => handleLogout(),
//         style: "destructive",
//       },
//     ]);
//   };

//   return (
//     <ScreenWrapper isModal={true} showPattren={true}>
//       <View style={styles.container}>
//         <View style={styles.content}>
//           <View style={{ flex: 1 }}>
//             <Header
//               title="Update Profile"
//               showBackButton={false}
//               rightElement={undefined}
//               leftIcon={
//                 Platform.OS == "android" && (
//                   <BackButton color={colors.neutral900} />
//                 )
//               }
//             />
//             <ScrollView contentContainerStyle={styles.form}>
//               <View style={styles.avatarContainer}>
//                 <Avatar
//                   uri={
//                     typeof userData.avatar === "string"
//                       ? userData.avatar
//                       : (userData.avatar?.uri ?? user?.avatar ?? null)
//                   }
//                   size={200}
//                 />
//                 <TouchableOpacity style={styles.editIcon} onPress={PickImage}>
//                   <Icon.PencilIcon
//                     color={colors.deepGold}
//                     size={VerticalScale(25)}
//                   />
//                 </TouchableOpacity>
//               </View>
//               <View style={{ gap: spacingY._5 }}>
//                 <View style={styles.inputContainer}>
//                   <Typos
//                     style={{ paddingLeft: spacingX._10 }}
//                     fontWeight="bold"
//                     size={20}
//                   >
//                     Email
//                   </Typos>
//                   <Input
//                     containerStyle={{
//                       paddingLeft: spacingX._15,
//                       backgroundColor: colors.neutral350,
//                       borderColor: colors.neutral350,
//                     }}
//                     value={userData.email}
//                     onChangeText={(value) => {
//                       setUserData({ ...userData, email: value });
//                     }}
//                     editable={false}
//                   />
//                 </View>
//                 <View style={styles.inputContainer}>
//                   <Typos
//                     style={{ paddingLeft: spacingX._10 }}
//                     fontWeight="bold"
//                     size={20}
//                   >
//                     Name
//                   </Typos>
//                   <Input
//                     containerStyle={{
//                       borderColor: colors.neutral350,
//                       paddingLeft: spacingX._15,
//                     }}
//                     value={userData.name}
//                     onChangeText={(value) => {
//                       setUserData({ ...userData, name: value });
//                     }}
//                     editable={true}
//                   />
//                 </View>
//               </View>
//             </ScrollView>
//             <View style={styles.footer}>
//               {loading ? (
//                 <ActivityIndicator size="large" color={colors.deepGold} />
//               ) : (
//                 <>
//                   <Button
//                     onPress={showConfirmationNotification}
//                     style={{
//                       height: VerticalScale(56),
//                       width: VerticalScale(56),
//                       backgroundColor: colors.rose,
//                     }}
//                   >
//                     <Icon.SignOutIcon
//                       style={{ marginLeft: 12 }}
//                       weight="bold"
//                       size={VerticalScale(30)}
//                       color={colors.white}
//                     />
//                   </Button>
//                   <Button
//                     onPress={OnSubmit}
//                     loading={loading}
//                     style={{
//                       backgroundColor: colors.myBubble,
//                       width: 230,
//                       height: VerticalScale(56),
//                       borderRadius: 16,
//                       borderColor: colors.neutral500,
//                       borderWidth: 1.5,
//                       justifyContent: "center",
//                       alignItems: "center",
//                     }}
//                   >
//                     <Typos color={colors.black} size={22} fontWeight={"bold"}>
//                       Update
//                     </Typos>
//                   </Button>
//                 </>
//               )}
//             </View>
//           </View>
//         </View>
//       </View>

//     </ScreenWrapper>
//   );
// };

// export default ProfileModel;
// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     justifyContent: "space-between",
//   },

//   header: {
//     paddingHorizontal: spacingX._20,
//     paddingTop: spacingY._5,
//     paddingBottom: spacingY._40,
//     justifyContent: "space-between",
//     alignItems: "center",
//     flexDirection: "row",
//   },

//   content: {
//     flex: 1,
//     backgroundColor: colors.white,
//     borderTopLeftRadius: radius._50,
//     borderTopRightRadius: radius._50,
//     borderCurve: "continuous",
//     paddingHorizontal: spacingX._20,
//     paddingTop: spacingY._10,
//     shadowColor: "#000",
//     shadowOffset: {
//       width: 0,
//       height: -3,
//     },
//     shadowOpacity: 0.1,
//     shadowRadius: 10,
//     elevation: 5,
//   },

//   form: {
//     marginTop: spacingY._20,
//     gap: spacingY._20,
//   },

//   avatarContainer: {
//     position: "relative",
//     alignSelf: "center",
//     marginBottom: spacingY._20,
//   },

//   avatar: {
//     alignSelf: "center",
//     backgroundColor: colors.neutral300,
//     width: VerticalScale(135),
//     height: VerticalScale(135),
//     borderRadius: VerticalScale(67.5),
//     borderWidth: 1,
//     borderColor: colors.neutral500,
//     overflow: "hidden",
//   },

//   editIcon: {
//     position: "absolute",
//     bottom: spacingY._5,
//     right: spacingY._7,
//     borderRadius: 100,
//     backgroundColor: colors.neutral100,
//     shadowColor: colors.black,
//     shadowOffset: { width: 0, height: 0 },
//     shadowOpacity: 0.5,
//     shadowRadius: 10,
//     elevation: 5,
//     padding: spacingY._7,
//   },

//   inputContainer: {
//     gap: spacingY._7,
//   },

//   footer: {
//     gap: 15,
//     justifyContent: "center",
//     alignItems: "center",
//     flexDirection: "row",
//     paddingTop: spacingY._20,
//     paddingBottom: spacingY._20,
//     borderTopWidth: 1,
//     borderTopColor: colors.neutral200,
//     marginBottom: spacingY._10,
//   },
// });







import React, { useEffect, useState } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { themedAlert } from "@/components/ThemedDialog";
import { LinearGradient } from "expo-linear-gradient";
import * as Icon from "phosphor-react-native";
import * as ImagePicker from "expo-image-picker";
import { useRouter } from "expo-router";

import BackButton from "@/components/BackButton";
import Avatar from "@/components/Avatar";
import { customAvatarUri } from "@/constants/avatars";
import ScreenWrapper from "@/components/ScreenWrapper";
import CaramelButton from "@/components/CaramelButton";
import FloatingTabBar from "@/components/FloatingTabBar";
import { useBottomClearance } from "@/hooks/useBottomClearance";

import { fonts, mocha } from "@/constants/theme";
import { VerticalScale } from "@/utils/styling";
import { useAuth } from "@/context/authcontext";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { UserDataProps } from "@/types";
import { UpdatedProfile } from "@/socket/socketEvents";
import { ReadyToUploadFile } from "@/services/imageService";

/* ============================================================
   PROFILE FIELD
============================================================ */

const ProfileField = ({
  label,
  icon,
  value,
  onChangeText,
  placeholder,
  disabled = false,
  rightElement,
  keyboardType,
  autoCapitalize,
}: any) => {
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.fieldBlock}>
      <View style={styles.fieldLabelRow}>
        <Text style={styles.fieldLabel}>{label}</Text>

        {disabled && (
          <View style={styles.readOnlyLabel}>
            <Icon.LockSimpleIcon size={11} color={mocha.textMuted} weight="bold" />
            <Text style={styles.readOnlyText}>Read only</Text>
          </View>
        )}
      </View>

      <View
        style={[
          styles.inputBox,
          focused && !disabled && styles.inputBoxFocused,
          disabled && styles.inputBoxDisabled,
        ]}
      >
        <View style={styles.inputIcon}>{icon}</View>

        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder}
          placeholderTextColor={mocha.textFaint}
          selectionColor={mocha.accent}
          editable={!disabled}
          keyboardType={keyboardType}
          autoCapitalize={autoCapitalize}
          style={[styles.textInput, disabled && styles.disabledText]}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />

        {rightElement}
      </View>
    </View>
  );
};

/* ============================================================
   SCREEN
============================================================ */

const ProfileModel = () => {
  const { user, signOut, updateToken } = useAuth();

  const router = useRouter();

  const insets = useSafeAreaInsets();
  const clearance = useBottomClearance();

  const { height: screenHeight, width: screenWidth } = useWindowDimensions();

  const [loading, setIsLoading] = useState(false);
  // "Remove photo" pressed: on save the server clears the custom photo
  // and the assigned default picture shows again (never a new pick)
  const [removePhoto, setRemovePhoto] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  const [userData, setUserData] = useState<UserDataProps>({
    name: "",
    email: "",
    avatar: user?.avatar || null,
  });

  /* DEVICE ADAPTIVE VALUES */

  const isSmallDevice = screenHeight < 700;
  const horizontalPadding = screenWidth < 360 ? 20 : 25;
  const avatarSize = isSmallDevice ? 112 : 128;
  const avatarWrapperSize = isSmallDevice ? 136 : 156;

  // While typing, the tab bar is hidden and the action row sits on the inset.
  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => setKeyboardOpen(true),
    );
    const hide = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardOpen(false),
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  /* LOAD USER */

  useEffect(() => {
    setUserData({
      name: user?.name || "",
      email: user?.email || "",
      avatar: user?.avatar || null,
    });
  }, [user]);

  /* UPDATE RESPONSE */

  const ProcessOfProfileUpdating = (res: any) => {
    setIsLoading(false);

    if (res.success) {
      updateToken(res.data.token);
      router.back();
    } else {
      themedAlert("Profile", res.msg || "Unable to update profile.");
    }
  };

  /* SOCKET */

  useEffect(() => {
    UpdatedProfile(ProcessOfProfileUpdating);

    return () => {
      UpdatedProfile(ProcessOfProfileUpdating, true);
    };
  }, []);

  /* PICK IMAGE */

  const PickImage = async () => {
    const permissionResult =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      themedAlert(
        "Permission Required",
        "Permission to access your gallery is required.",
      );

      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      aspect: [1, 1],
      quality: 1,
    });

    if (!result.canceled) {
      setRemovePhoto(false);
      setUserData((previous) => ({
        ...previous,
        avatar: result.assets[0],
      }));
    }
  };

  /* UPDATE PROFILE */

  const OnSubmit = async () => {
    const { name, avatar } = userData;

    if (!name.trim()) {
      themedAlert("Profile", "Please enter your name first.");

      return;
    }

    try {
      setIsLoading(true);

      const data: any = {
        name: name.trim(),
        avatar,
      };

      if (removePhoto) {
        delete data.avatar;
        data.removeAvatar = true;
      }

      if (!removePhoto && avatar && typeof avatar !== "string") {
        const res = await ReadyToUploadFile(avatar, "profiles");

        if (!res.success) {
          setIsLoading(false);

          themedAlert(
            "Upload Failed",
            res.msg || "Unable to upload your image.",
          );

          return;
        }

        data.avatar = res.data;
      }

      UpdatedProfile(data);
    } catch (error: any) {
      console.log("Profile update error:", error);

      setIsLoading(false);

      themedAlert(
        "Update Failed",
        error?.message || "Something went wrong while updating your profile.",
      );
    }
  };

  /* LOGOUT */

  const handleLogout = async () => {
    try {
      router.back();
      await signOut();
    } catch (error) {
      console.log("Logout error:", error);
    }
  };

  const showLogoutConfirmation = () => {
    themedAlert(
      "Logout",
      "Are you sure you want to logout?",
      [
        {
          text: "Cancel",
          style: "cancel",
        },
        {
          text: "Logout",
          style: "destructive",
          onPress: handleLogout,
        },
      ],
      {
        cancelable: true,
      },
    );
  };

  /* AVATAR URI */

  const avatarUri = removePhoto
    ? null
    : typeof userData.avatar === "string"
      ? userData.avatar
      : (userData.avatar?.uri ?? user?.avatar ?? null);
  const hasCustomPhoto = !!customAvatarUri(avatarUri);

  const confirmRemovePhoto = () => {
    themedAlert(
      "Remove Photo?",
      "Your profile will show your default NexaChat picture again.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Remove",
          style: "destructive",
          onPress: () => {
            setRemovePhoto(true);
            setUserData((previous) => ({ ...previous, avatar: null }));
          },
        },
      ],
      { cancelable: true },
    );
  };

  /* SCREEN */

  return (
    <ScreenWrapper padBottom={false}>
      <KeyboardAvoidingView
        style={styles.root}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* ======================================================
            HERO (shorter, mocha)
        ====================================================== */}
        <View
          style={[
            styles.hero,
            { height: VerticalScale(175), paddingHorizontal: horizontalPadding },
          ]}
        >
          <View style={[styles.heroCircle, styles.circleOne]} />
          <View style={[styles.heroCircle, styles.circleTwo]} />
          <View style={[styles.heroCircleSmall, styles.circleThree]} />

          <View style={styles.topBar}>
            <View style={styles.backArea}>
              <BackButton iconsize={23} color="#FFFFFF" />
            </View>

            <View style={styles.pageTitleBox}>
              <Text style={styles.pageTitle}>Edit Profile</Text>
              <Text style={styles.pageSubtitle}>Account settings</Text>
            </View>

            <Pressable hitSlop={10} onPress={() => router.back()} style={styles.closeButton}>
              <Icon.XIcon size={21} color="#FFFFFF" weight="bold" />
            </Pressable>
          </View>

          <View style={styles.heroContent}>
            <Text style={styles.heroTitle}>Make it yours.</Text>
          </View>
        </View>

        {/* ======================================================
            DARK SHEET
        ====================================================== */}
        <LinearGradient colors={mocha.sheet} style={styles.mainArea}>
          <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.scrollContent,
              { paddingHorizontal: horizontalPadding, paddingBottom: VerticalScale(20) },
            ]}
          >
            {/* PROFILE HEADER */}
            <View style={styles.profileHeader}>
              <View
                style={{
                  width: VerticalScale(avatarWrapperSize + 28),
                  height: VerticalScale(avatarWrapperSize + 28),
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                {/* glass rings around the avatar */}
                <View
                  style={[
                    styles.glassRing,
                    {
                      width: VerticalScale(avatarWrapperSize + 28),
                      height: VerticalScale(avatarWrapperSize + 28),
                    },
                  ]}
                />
                <View
                  style={[
                    styles.glassRing,
                    styles.glassRingInner,
                    {
                      width: VerticalScale(avatarWrapperSize + 8),
                      height: VerticalScale(avatarWrapperSize + 8),
                    },
                  ]}
                />
                <View
                  style={[
                    styles.avatarFrame,
                    {
                      width: VerticalScale(avatarWrapperSize - 12),
                      height: VerticalScale(avatarWrapperSize - 12),
                      borderRadius: VerticalScale((avatarWrapperSize - 12) / 2),
                    },
                  ]}
                >
                  <Avatar
                    testID="edit-profile-avatar"
                    uri={avatarUri}
                    defaultAvatarId={user?.defaultAvatarId}
                    size={avatarSize}
                  />
                </View>

                {/* EDIT BUTTON */}
                <Pressable
                  onPress={PickImage}
                  style={({ pressed }) => [
                    styles.avatarEdit,
                    { right: VerticalScale(10), bottom: VerticalScale(14) },
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <Icon.PencilSimpleIcon
                    size={isSmallDevice ? 18 : 21}
                    color={mocha.onCaramel}
                    weight="bold"
                  />
                </Pressable>
              </View>

              {/* USER NAME on a caramel plate */}
              <LinearGradient
                colors={[mocha.caramel[0], mocha.caramel[1]]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.nameGradient}
              >
                <Text style={styles.uniqueUserName}>{userData.name || "Your Name"}</Text>
              </LinearGradient>

              <Pressable hitSlop={8} onPress={PickImage}>
                <Text style={styles.changePhoto}>Change profile photo</Text>
              </Pressable>
              {hasCustomPhoto && (
                <Pressable hitSlop={8} onPress={confirmRemovePhoto} testID="remove-photo">
                  <Text style={[styles.changePhoto, styles.removePhoto]}>Remove photo</Text>
                </Pressable>
              )}
            </View>

            {/* DETAILS */}
            <View style={styles.detailsSection}>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionIndicator} />
                <Text style={styles.sectionTitle}>Personal Information</Text>
              </View>

              {/* EMAIL */}
              <ProfileField
                label="Email Address"
                value={userData.email}
                placeholder="Enter your email"
                disabled={true}
                keyboardType="email-address"
                autoCapitalize="none"
                icon={<Icon.At size={16} color={mocha.accent} />}
                rightElement={
                  <View style={styles.lockContainer}>
                    <Icon.LockSimpleIcon size={14} color={mocha.textMuted} weight="bold" />
                  </View>
                }
              />

              {/* NAME */}
              <ProfileField
                label="Full Name"
                value={userData.name}
                placeholder="Enter your name"
                autoCapitalize="words"
                onChangeText={(value: string) => {
                  setUserData((previous) => ({
                    ...previous,
                    name: value,
                  }));
                }}
                icon={<Icon.UserIcon size={16} color={mocha.accent} />}
              />

              {/* INFO */}
              <View style={styles.infoBox}>
                <View style={styles.infoIcon}>
                  <Icon.InfoIcon size={17} color={mocha.accentLight} weight="bold" />
                </View>
                <Text style={styles.infoText}>
                  Your email is linked to your account and can’t be changed here.
                </Text>
              </View>
            </View>
          </ScrollView>

          {/* ====================================================
              ACTION ROW: logout + Save Changes.
              Bottom padding = tab bar height + live inset, so it always clears
              the floating bar; with the keyboard open the bar is hidden and
              the row sits on the inset instead.
          ==================================================== */}
          <View
            style={[
              styles.bottomBar,
              {
                paddingHorizontal: horizontalPadding,
                paddingBottom: keyboardOpen ? Math.max(insets.bottom, 10) : clearance,
              },
            ]}
          >
            <Pressable
              onPress={showLogoutConfirmation}
              accessibilityLabel="Logout"
              style={({ pressed }) => [styles.logoutButton, pressed && { opacity: 0.75 }]}
            >
              <Icon.SignOutIcon size={23} color={mocha.accent} weight="bold" />
            </Pressable>

            <CaramelButton
              title="Save Changes"
              onPress={OnSubmit}
              loading={loading}
              style={{ flex: 1 }}
              right={
                <View style={styles.arrowCircle}>
                  <Icon.ArrowRightIcon size={17} color={mocha.onCaramel} weight="bold" />
                </View>
              }
            />
          </View>
        </LinearGradient>
      </KeyboardAvoidingView>

      {!keyboardOpen && <FloatingTabBar active="profile" nested />}
    </ScreenWrapper>
  );
};

export default ProfileModel;

/* ==============================================================
   STYLES
============================================================== */

const styles = StyleSheet.create({
  root: { flex: 1 },

  /* HERO */
  hero: {
    paddingBottom: VerticalScale(24),
    justifyContent: "space-between",
    overflow: "hidden",
  },
  heroCircle: { position: "absolute", width: 230, height: 230, borderRadius: 999 },
  circleOne: { top: -105, right: -80, backgroundColor: mocha.circle },
  circleTwo: { bottom: -125, left: -95, backgroundColor: "rgba(138,79,48,0.55)" },
  heroCircleSmall: { position: "absolute", width: 100, height: 100, borderRadius: 999 },
  circleThree: { top: "40%", right: "14%", backgroundColor: "rgba(213,142,80,0.14)" },

  topBar: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: VerticalScale(8),
  },
  backArea: { width: 42, height: 42, alignItems: "flex-start", justifyContent: "center" },
  pageTitleBox: { flex: 1, alignItems: "center", justifyContent: "center" },
  pageTitle: { fontSize: 17, fontFamily: fonts.extrabold, color: "#FFFFFF" },
  pageSubtitle: { marginTop: 1, fontSize: 10, fontFamily: fonts.medium, color: mocha.textMuted },
  closeButton: { width: 42, height: 42, alignItems: "flex-end", justifyContent: "center" },

  heroContent: { paddingBottom: VerticalScale(18) },
  heroTitle: { fontSize: 30, fontFamily: fonts.extrabold, color: "#FFFFFF" },

  /* SHEET */
  mainArea: {
    flex: 1,
    marginTop: -28,
    borderTopLeftRadius: 40,
    borderTopRightRadius: 40,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  scrollContent: { paddingTop: VerticalScale(20) },

  /* PROFILE HEADER */
  profileHeader: { alignItems: "center", marginBottom: VerticalScale(22) },
  glassRing: {
    position: "absolute",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: mocha.glassBorder,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  glassRingInner: { borderColor: mocha.glassBorderCaramel, backgroundColor: "rgba(213,142,80,0.08)" },
  avatarFrame: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#1A0D08",
    borderWidth: 2,
    borderColor: mocha.accentLight,
    overflow: "hidden",
  },
  avatarEdit: {
    position: "absolute",
    width: VerticalScale(44),
    height: VerticalScale(44),
    borderRadius: VerticalScale(22),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: mocha.accent,
    borderWidth: 2,
    borderColor: "#160B08",
  },
  profileNameRow: { marginTop: 4 },
  nameGradient: {
    marginTop: VerticalScale(4),
    paddingHorizontal: 14,
    paddingVertical: 4,
    borderRadius: 6,
    overflow: "hidden",
  },
  uniqueUserName: { fontSize: 18, fontFamily: fonts.extrabold, color: mocha.onCaramel },
  changePhoto: {
    marginTop: VerticalScale(8),
    fontSize: 12,
    fontFamily: fonts.bold,
    color: mocha.accentLight,
    textDecorationLine: "underline",
  },
  removePhoto: {
    marginTop: VerticalScale(6),
    color: mocha.textMuted,
  },

  /* DETAILS */
  detailsSection: { gap: VerticalScale(15) },
  sectionHeader: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 4 },
  sectionIndicator: { width: 4, height: 28, borderRadius: 3, backgroundColor: mocha.accent },
  sectionTitle: { fontSize: 17, fontFamily: fonts.extrabold, color: "#FFFFFF" },

  /* FIELD */
  fieldBlock: { width: "100%" },
  fieldLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 5,
    marginBottom: 6,
  },
  fieldLabel: {
    fontSize: 11,
    fontFamily: fonts.bold,
    letterSpacing: 0.7,
    textTransform: "uppercase",
    color: mocha.textMuted,
  },
  readOnlyLabel: { flexDirection: "row", alignItems: "center", gap: 4 },
  readOnlyText: { fontSize: 9, fontFamily: fonts.semibold, color: mocha.textMuted },
  inputBox: {
    minHeight: VerticalScale(52),
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    backgroundColor: "rgba(255,255,255,0.06)",
    borderWidth: 1,
    borderColor: mocha.glassBorder,
    borderRadius: 14,
  },
  inputBoxFocused: { borderColor: mocha.accent },
  inputBoxDisabled: { backgroundColor: "rgba(255,255,255,0.03)" },
  inputIcon: {
    width: 30,
    height: 30,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(213,142,80,0.18)",
    borderRadius: 9,
  },
  textInput: {
    flex: 1,
    height: "100%",
    paddingVertical: 0,
    fontSize: 15,
    fontFamily: fonts.medium,
    color: "#FFFFFF",
  },
  disabledText: { color: mocha.textMuted },
  lockContainer: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 8,
  },

  /* INFO */
  infoBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "rgba(213,142,80,0.10)",
    borderWidth: 1,
    borderColor: mocha.glassBorderCaramel,
    borderRadius: 14,
  },
  infoIcon: {
    width: 31,
    height: 31,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.08)",
    borderRadius: 9,
  },
  infoText: { flex: 1, fontSize: 11, lineHeight: 16, fontFamily: fonts.regular, color: mocha.textMuted },

  /* ACTION ROW */
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingTop: VerticalScale(12),
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: "rgba(255,255,255,0.12)",
  },
  logoutButton: {
    width: VerticalScale(54),
    height: VerticalScale(54),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(213,142,80,0.12)",
    borderWidth: 1,
    borderColor: mocha.glassBorderCaramel,
    borderRadius: 18,
  },
  arrowCircle: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.55)",
  },
});
