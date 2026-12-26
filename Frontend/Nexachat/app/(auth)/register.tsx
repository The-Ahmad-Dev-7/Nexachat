// import BackButton from "@/components/BackButton";
// import Button from "@/components/Button";
// import Input from "@/components/Input";
// import ScreenWrapper from "@/components/ScreenWrapper";
// import Typos from "@/components/typos";
// import { colors, radius, spacingX, spacingY } from "@/constants/theme";
// import { useAuth } from "@/context/authcontext";
// import { VerticalScale } from "@/utils/styling";
// import { Ionicons } from "@expo/vector-icons";
// import { useRouter } from "expo-router";
// import * as Icon from "phosphor-react-native";
// import React, { useRef, useState } from "react";
// import {
//   Alert,
//   KeyboardAvoidingView,
//   Platform,
//   StyleSheet,
//   TouchableOpacity,
//   View,
// } from "react-native";

// const Register = () => {
//   const nameRef = useRef("");
//   const emailRef = useRef("");
//   const passwordRef = useRef("");
//   const router = useRouter();
//   const [isloading, setisloading] = useState(false);
//   const [showpassword, setshowpassword] = useState(false);
//   const { signUp } = useAuth();
//   const handleSubmit = async () => {
//     console.log("Name:", nameRef.current);
//     console.log("Email:", emailRef.current);
//     console.log("Password:", passwordRef.current);
//     if (
//       !nameRef.current.trim() ||
//       !emailRef.current.trim() ||
//       !passwordRef.current.trim()
//     ) {
//       Alert.alert("Sign Up ", "Please fill up the all fields ");
//       return;
//     }

//     // the try catch block is used by the sign up hook
//     //  try {
//     //       setisloading(true);
//     //       await signUp(nameRef.current, emailRef.current, passwordRef.current ,"");
//     //     } catch (error: any) {
//     //       Alert.alert("Registration Failed  !  ", error.message);
//     //     } finally {
//     //       setisloading(false);
//     //     }
//     try {
//       setisloading(true);

//       await signUp(nameRef.current, emailRef.current, passwordRef.current, "");
//     } catch (error: any) {
//       console.log("===== SIGNUP ERROR =====");

//       if (error.response) {
//         console.log("STATUS:", error.response.status);
//         console.log("DATA:", error.response.data);

//         Alert.alert(
//           "Registration Failed",
//           error.response.data.msg ||
//             error.response.data.message ||
//             "Unknown server error",
//         );
//       } else {
//         console.log("ERROR:", error);

//         Alert.alert("Registration Failed", error.message || "Network Error");
//       }
//     } finally {
//       setisloading(false);
//     }
//   };

//   return (
//     <KeyboardAvoidingView
//       style={{ flex: 1 }}
//       behavior={Platform.OS === "ios" ? "padding" : "height"}
//     >
//       <ScreenWrapper style={styles.container} showPattren={true}>
//         <View style={styles.header}>
//           <BackButton iconsize={30} color={colors.white} />
//           <Typos
//             style={{ paddingRight: 154 }}
//             fontWeight="700"
//             color={colors.white}
//             size={18}
//           >
//             Back
//           </Typos>
//           <Typos color={colors.white} fontWeight="700" size={18}>
//             Need help ?
//           </Typos>
//         </View>
//         <View style={styles.content}>
//           <View style={styles.form}>
//             <Typos color={colors.black} fontWeight="bold" size={20}>
//               Getting Started
//             </Typos>
//             <Typos color={colors.black}>Create Account to continue .</Typos>
//             <Input
//               placeholder="Enter your Name :"
//               onChangeText={(value: string) => (nameRef.current = value)}
//               icon={
//                 <Icon.User size={VerticalScale(25)} color={colors.neutral600} />
//               }
//             />
//             <Input
//               placeholder="Enter  Email : "
//               onChangeText={(value: string) => (emailRef.current = value)}
//               icon={
//                 <Icon.At size={VerticalScale(25)} color={colors.neutral600} />
//               }
//             />
//             <Input
//               placeholder="Enter password : "
//               onChangeText={(value: string) => (passwordRef.current = value)}
//               secureTextEntry={!showpassword}
//               icon={
//                 <Icon.LockIcon
//                   size={VerticalScale(25)}
//                   color={colors.neutral600}
//                 />
//               }
//               rightIcon={
//                 <TouchableOpacity
//                   onPress={() => setshowpassword(!showpassword)}
//                 >
//                   <Ionicons
//                     style={{ alignSelf: "flex-end" }}
//                     name={showpassword ? "eye-outline" : "eye-off-outline"}
//                     size={24}
//                   />
//                 </TouchableOpacity>
//               }
//             />
//             <Button
//               onPress={handleSubmit}
//               style={{
//                 backgroundColor: colors.myBubble,
//                 width: 220,
//                 height: 45,
//                 borderRadius: 12,
//                 borderColor: colors.neutral500,
//                 borderWidth: 1.5,
//                 marginTop: 55,
//                 marginBottom: 22,
//                 paddingLeft: 70,
//               }}
//             >
//               <Typos color={colors.black} size={22} fontWeight={"bold"}>
//                 Sign Up
//               </Typos>
//             </Button>
//           </View>
//           <View style={styles.footer}>
//             <Typos style={{ color: colors.neutral800 }} fontWeight="300">
//               Already have Account ?
//             </Typos>
//             <TouchableOpacity onPress={() => router.push("/(auth)/login")}>
//               <Typos style={{ color: colors.rose  , textDecorationLine:"underline"}} size={18} fontWeight="bold">
//                 Login
//               </Typos>
//             </TouchableOpacity>
//           </View>
//         </View>
//       </ScreenWrapper>
//     </KeyboardAvoidingView>
//   );
// };

// export default Register;

// const styles = StyleSheet.create({
//   container: {
//     flex: 1,
//     justifyContent: "space-between",
//   },
//   header: {
//     paddingHorizontal: spacingX._20,
//     paddingTop: spacingY._5,
//     paddingBottom: spacingY._40, // increase the white space of chatting background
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
//     alignContent: "center",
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
//   footer: {
//     gap: 5,
//     justifyContent: "center",
//     alignItems: "center",
//     flexDirection: "row",
//   },
// });






import GoogleButton from "@/components/GoogleButton";
import CaramelButton from "@/components/CaramelButton";
import { AuthLayout, AuthField, OrDivider } from "@/components/AuthLayout";
import { fonts, mocha } from "@/constants/theme";
import { useAuth } from "@/context/authcontext";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Icon from "phosphor-react-native";
import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { themedAlert } from "@/components/ThemedDialog";

const Register = () => {
  const nameRef = useRef("");
  const emailRef = useRef("");
  const passwordRef = useRef("");
  const router = useRouter();
  const [isloading, setisloading] = useState(false);
  const [showpassword, setshowpassword] = useState(false);
  const { signUp, updateToken } = useAuth();

  const handleSubmit = async () => {
    if (!nameRef.current.trim() || !emailRef.current.trim() || !passwordRef.current.trim()) {
      themedAlert("Sign Up", "Please fill up all fields");
      return;
    }
    try {
      setisloading(true);
      await signUp(nameRef.current, emailRef.current, passwordRef.current, "");
    } catch (error: any) {
      if (error.response) {
        themedAlert("Registration Failed", error.response.data.msg || error.response.data.message || "Unknown server error");
      } else {
        themedAlert("Registration Failed", error.message || "Network Error");
      }
    } finally {
      setisloading(false);
    }
  };

  return (
    <AuthLayout title="Getting Started" subtitle="Create an account to continue.">
      <AuthField
        label="Full name"
        placeholder="Enter your name"
        autoComplete="name"
        onChangeText={(v: string) => (nameRef.current = v)}
        icon={<Icon.User size={16} color={mocha.accent} />}
      />
      <AuthField
        label="Email"
        placeholder="Enter email"
        autoComplete="email"
        keyboardType="email-address"
        autoCapitalize="none"
        onChangeText={(v: string) => (emailRef.current = v)}
        icon={<Icon.At size={16} color={mocha.accent} />}
      />
      <AuthField
        label="Password"
        placeholder="Enter password"
        secureTextEntry={!showpassword}
        autoComplete="password-new"
        onChangeText={(v: string) => (passwordRef.current = v)}
        icon={<Icon.Lock size={16} color={mocha.accent} />}
        rightIcon={
          <Pressable hitSlop={10} onPress={() => setshowpassword(!showpassword)}>
            <Ionicons
              name={showpassword ? "eye-outline" : "eye-off-outline"}
              size={22}
              color={mocha.textMuted}
            />
          </Pressable>
        }
      />

      <CaramelButton title="Sign Up" onPress={handleSubmit} loading={isloading} style={{ marginTop: 6 }} />

      <View style={styles.footer}>
        <Text style={styles.footerText}>Already have an account ?</Text>
        <Pressable hitSlop={8} onPress={() => router.push("/(auth)/login")}>
          <Text style={styles.footerLink}>Login</Text>
        </Pressable>
      </View>

      <OrDivider />

      <GoogleButton
        onSession={async (session) => {
          await updateToken(session.token);
          router.replace("/(main)/home");
        }}
        onError={(message) => themedAlert("Google Sign-In", message)}
      />
    </AuthLayout>
  );
};

export default Register;

const styles = StyleSheet.create({
  footer: { flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 6, marginTop: 14 },
  footerText: { color: mocha.textMuted, fontFamily: fonts.medium, fontSize: 13 },
  footerLink: {
    color: mocha.accent,
    fontFamily: fonts.extrabold,
    fontSize: 14,
    textDecorationLine: "underline",
  },
});
