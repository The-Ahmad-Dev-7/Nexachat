// import {
//   KeyboardAvoidingView,
//   Platform,
//   StyleSheet,
//   Text,
//   View,
//   TouchableOpacity,
//   ScrollView,
// } from "react-native";
// import React, { useEffect, useState } from "react";
// import {
//   getconversation,
//   newConversation,
//   newMessage,
//   TestSockets,
// } from "@/socket/socketEvents";
// import ScreenWrapper from "@/components/ScreenWrapper";
// import Typos from "@/components/typos";
// import { colors, radius, spacingX, spacingY } from "@/constants/theme";
// import { useAuth } from "@/context/authcontext";
// import * as Icon from "phosphor-react-native";

// import { getSocket } from "@/socket/sockets";
// import { router, useRouter } from "expo-router";
// import { VerticalScale } from "@/utils/styling";
// import MyConversationList from "@/components/conversationList";
// import Loading from "@/components/Loading";
// import Button from "@/components/Button";
// import { ConversationProps, ResponseProps } from "@/types";

// // import {TestSocket}  from "../"
// const Home = () => {
//   const { user } = useAuth();
//   const [selectTab, setselectedTab] = useState(0);
//   const [loading, setLoading] = useState(false);
//   const [conversation, setConversations] = useState<ConversationProps[]>([]);
//   console.log("User :", user);
//   const router = useRouter();
//   //Temporarily Commented to use

//   // useEffect(()=>{

//   //   const checkSocket = getSocket();

//   //   console.log("Current socket:", checkSocket?.id);

//   //   TestSockets(TestSocketCallBackHandler);

//   //   TestSockets({
//   //     message:"Hello backend"
//   //   });

//   //   return ()=>{
//   //     TestSockets(TestSocketCallBackHandler,true);
//   //   }

//   // },[]);
//   useEffect(() => {
//     getconversation(processOfGettingConversation);
//     newConversation(newConversationHandlerhere);
//     getconversation(null);
//     newMessage(newMessageUpdateHandler);
//     return () => {
//       getconversation(processOfGettingConversation, true);
//       newConversation(newConversationHandlerhere, true);
//       newMessage(newMessageUpdateHandler, true);
//     };
//   }, []);

//   const newConversationHandlerhere = (res: ResponseProps) => {
//     if (!res.success || !res.data?.isNew) return;

//     setConversations((prev: any[]) => {
//       const exists = prev.some(
//         (conversation) => conversation._id === res.data._id,
//       );

//       if (exists) return prev;

//       return [res.data, ...prev];
//     });
//   };
//   const processOfGettingConversation = (res: any) => {
//     console.log("Process of Getting New Conversation", res);
//     if (res.success) {
//       setConversations(res.data);
//     }
//   };

//   const TestSocketCallBackHandler = (data: any) => {
//     console.log("Backend Response:", data);
//   };

//   const newMessageUpdateHandler = (res: ResponseProps) => {
//     if (res.success) {
//       let ConversationId = res.data.conversationId;
//       setConversations((prev) => {
//         let UpdatedConversationItem = prev.map((item) => {
//           if (item._id == ConversationId) item.lastMessage = res.data;
//           return item;
//         });
//         return UpdatedConversationItem;
//       });
//     }
//   };


//   let directConversation = conversation
//     .filter((item: ConversationProps) => item.type == "direct")
//     .sort((a: ConversationProps, b: ConversationProps) => {
//       const aDate = a.lastMessage?.createdAt || a.createdAt;
//       const bDate = b.lastMessage?.createdAt || b.createdAt;
//       return new Date(bDate).getTime() - new Date(aDate).getTime();
//     });
//   let groupConversation = conversation
//     .filter((item: ConversationProps) => item.type == "group")
//     .sort((a: ConversationProps, b: ConversationProps) => {
//       const aDate = a.lastMessage?.createdAt || a.createdAt;
//       const bDate = b.lastMessage?.createdAt || b.createdAt;
//       return new Date(bDate).getTime() - new Date(aDate).getTime();
//     });
//   // let directConversation  =[];
//   // let groupConversation = [];
//   return (
//     <KeyboardAvoidingView
//       style={{ flex: 1 }}
//       behavior={Platform.OS === "ios" ? "padding" : "height"}
//     >
//       <ScreenWrapper
//         style={styles.container}
//         showPattren={true}
//         backgroundOpacity={1}
//       >
//         <View style={styles.header}>
//           <Typos
//             color={colors.white}
//             size={17}
//             textProps={{ numberOfLines: 1 }}
//           >
//             Welcome Back ,🤗{"  "}
//             <Typos color={colors.warmOrange} size={23} fontWeight="bold">
//               {user?.name}
//             </Typos>
//             {"    "}👋
//           </Typos>
//           <TouchableOpacity onPress={() => router.push("/profileModel")}>
//             <Icon.GearSix size={30} color={colors.white} />
//           </TouchableOpacity>
//           {/*      
//      <Typos color={colors.white}    fontWeight="bold" size={18} style={{paddingLeft: 55}}>
//       Log out
//      </Typos>
//      <LogoutButton    iconsize={30} color={colors.warmOrange} /> */}
//         </View>
//         <View style={styles.content}>
//           <ScrollView
//             showsVerticalScrollIndicator={false}
//             contentContainerStyle={{ paddingVertical: spacingY._20 }}
//           >
//             <View style={styles.nevBar}>
//               <View style={styles.tabs}>
//                 <TouchableOpacity
//                   onPress={() => setselectedTab(0)}
//                   style={[
//                     styles.tabStyle,
//                     selectTab == 0 && styles.avtiveTabBarStyle,
//                   ]}
//                 >
//                   <Typos color={colors.black} size={16} fontWeight="600">
//                     {" "}
//                     Direct Messages
//                   </Typos>
//                 </TouchableOpacity>
//                 <TouchableOpacity
//                   onPress={() => setselectedTab(1)}
//                   style={[
//                     styles.tabStyle,
//                     selectTab == 1 && styles.avtiveTabBarStyle,
//                   ]}
//                 >
//                   <Typos color={colors.black} size={16} fontWeight="600">
//                     {" "}
//                     Groups{" "}
//                   </Typos>
//                 </TouchableOpacity>
//               </View>
//             </View>
//             <View style={styles.conversationList}>
//               {selectTab == 0 &&
//                 directConversation.map((item: ConversationProps, index) => {
//                   return (
//                     <MyConversationList
//                       key={index}
//                       item={item}
//                       router={router}
//                       showDivider={directConversation.length != index + 1}
//                     />
//                   );
//                 })}

//               {selectTab == 1 &&
//                 groupConversation.map((item: any, index) => {
//                   return (
//                     <MyConversationList
//                       key={index}
//                       item={item}
//                       router={router}
//                       showDivider={directConversation.length != index + 1}
//                     />
//                   );
//                 })}
//             </View>
//             {!loading && selectTab == 0 && directConversation.length === 0 && (
//               <Typos size={16} fontWeight="600" style={{ textAlign: "center" }}>
//                 You don't have any Message yet
//               </Typos>
//             )}
//             {!loading && selectTab == 1 && groupConversation.length === 0 && (
//               <Typos size={16} fontWeight="600" style={{ textAlign: "center" }}>
//                 No Group Created yet
//               </Typos>
//             )}
//           </ScrollView>
//         </View>
//         <Button
//           style={styles.floatingButton}
//           onPress={() =>
//             router.push({
//               pathname: "/(main)/NewUserConversationModel",
//               params: {
//                 isGroup: String(selectTab),
//               },
//             })
//           }
//         >
//           <Icon.Plus
//             color={colors.black}
//             size={VerticalScale(30)}
//             weight="bold"
//           />
//         </Button>
//       </ScreenWrapper>
//     </KeyboardAvoidingView>
//   );
// };

// export default Home;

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

//   nevBar: {
//     flexDirection: "row",
//     gap: spacingX._15,
//     alignItems: "center",
//     paddingHorizontal: spacingX._10,
//   },

//   tabs: {
//     flexDirection: "row",
//     gap: spacingX._10,
//     flex: 1,
//     justifyContent: "center",
//     alignItems: "center",
//   },

//   tabStyle: {
//     paddingVertical: spacingY._10,
//     paddingHorizontal: spacingX._20,
//     borderRadius: radius.full,
//     backgroundColor: colors.neutral200,
//   },
//   avtiveTabBarStyle: {
//     backgroundColor: colors.primaryLight,
//   },
//   conversationList: {
//     paddingVertical: spacingY._20,
//   },
//   SettingIcon: {
//     padding: spacingY._10,
//     borderRadius: radius.full,
//     backgroundColor: colors.neutral700,
//   },
//   floatingButton: {
//     height: VerticalScale(50),
//     width: VerticalScale(50),
//     borderRadius: 100,
//     position: "absolute",
//     bottom: VerticalScale(30),
//     right: VerticalScale(30),
//   },
// });












import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import React, { useEffect, useMemo, useState } from "react";
import {
  getconversation,
  newConversation,
  newMessage,
} from "@/socket/socketEvents";
import ScreenWrapper from "@/components/ScreenWrapper";
import { fonts, mocha, tabBarMetrics } from "@/constants/theme";
import { useAuth } from "@/context/authcontext";
import * as Icon from "phosphor-react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useFocusEffect } from "expo-router/react-navigation";
import { VerticalScale } from "@/utils/styling";
import MyConversationList from "@/components/conversationList";
import Avatar from "@/components/Avatar";
import Logo from "@/components/Logo";
import GlassSurface from "@/components/GlassSurface";
import SearchField from "@/components/SearchField";
import FloatingTabBar from "@/components/FloatingTabBar";
import { useBottomClearance } from "@/hooks/useBottomClearance";
import { ConversationProps, ResponseProps } from "@/types";
import { takeChatPhoto } from "@/services/mediaService";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getSocket } from "@/socket/sockets";
import { usePresence } from "@/socket/presence";
import { showDialog, showToast } from "@/components/ThemedDialog";
import { deleteConversationRequest } from "@/services/chatApi";
import { dismissConversationNotifications } from "@/services/notificationService";

type Chip = "all" | "direct" | "groups";
const CHIPS: { key: Chip; label: string }[] = [
  { key: "all", label: "All" },
  { key: "direct", label: "Direct" },
  { key: "groups", label: "Groups" },
];

const Home = () => {
  const { user } = useAuth();
  const insets = useSafeAreaInsets();
  const listPadding = useBottomClearance();
  const { filter } = useLocalSearchParams<{ filter?: string }>();
  const [chip, setChip] = useState<Chip>("all");
  const [loading, setLoading] = useState(false);
  const [conversation, setConversations] = useState<ConversationProps[]>([]);
  const [searchText, setSearchText] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [sendingPhoto, setSendingPhoto] = useState(false);
  const router = useRouter();
  const onlineIds = usePresence();

  // The floating tab bar drives the chip: Chats -> All, Groups -> Groups
  useEffect(() => {
    if (filter === "groups") setChip("groups");
    else if (filter === "all") setChip((c) => (c === "groups" ? "all" : c));
  }, [filter]);

  // some auth payloads use `_id` instead of `id`. Fall back so this never goes undefined.
  const currentUserId = user?.id || (user as any)?._id;

  useEffect(() => {
    getconversation(processOfGettingConversation);
    newConversation(newConversationHandlerhere);
    newMessage(newMessageUpdateHandler);
    return () => {
      getconversation(processOfGettingConversation, true);
      newConversation(newConversationHandlerhere, true);
      newMessage(newMessageUpdateHandler, true);
    };
  }, []);

  // Live unread counts pushed by the server (new message / markRead from any device)
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return;
    const onUnread = (p: { conversationId: string; unreadCount: number }) => {
      setConversations((prev) =>
        prev.map((c) =>
          c._id === p.conversationId ? { ...c, unreadCount: p.unreadCount } : c
        )
      );
    };
    socket.on("unreadUpdate", onUnread);

    // "Delete chat" from this or another of my devices
    const onChatDeleted = (p: { conversationId: string }) => {
      setConversations((prev) => prev.filter((c) => c._id !== p.conversationId));
    };
    socket.on("conversationDeleted", onChatDeleted);

    // a deleted message may have been the preview: the server recomputes it
    const onMessageDeleted = () => getconversation(null);
    socket.on("messageDeleted", onMessageDeleted);

    return () => {
      socket.off("unreadUpdate", onUnread);
      socket.off("conversationDeleted", onChatDeleted);
      socket.off("messageDeleted", onMessageDeleted);
    };
  }, []);

  // Refresh whenever the screen regains focus (e.g. after creating a group)
  useFocusEffect(
    React.useCallback(() => {
      getconversation(null);
    }, [])
  );

  const newConversationHandlerhere = (res: ResponseProps) => {
    if (!res.success || !res.data?.isNew) return;
    setConversations((prev: any[]) => {
      const exists = prev.some((c) => c._id === res.data._id);
      if (exists) return prev;
      return [res.data, ...prev];
    });
  };

  const processOfGettingConversation = (res: any) => {
    if (res.success) setConversations(res.data);
  };

  const newMessageUpdateHandler = (res: ResponseProps) => {
    if (!res.success) return;
    const ConversationId = res.data.conversationId;

    setConversations((prev) => {
      const existsAlready = prev.some((item) => item._id == ConversationId);

      if (!existsAlready) {
        getconversation(null);
        return prev;
      }

      return prev.map((item) =>
        item._id == ConversationId ? { ...item, lastMessage: res.data } : item
      );
    });
  };

  const getOtherParticipant = (item: any) => {
    return item?.participants?.find(
      (p: any) => String(p?._id ?? p?.id) !== String(currentUserId)
    );
  };

  const byRecent = (a: ConversationProps, b: ConversationProps) => {
    const aDate = a.lastMessage?.createdAt || a.createdAt;
    const bDate = b.lastMessage?.createdAt || b.createdAt;
    return new Date(bDate).getTime() - new Date(aDate).getTime();
  };

  const directConversation = useMemo(
    () => conversation.filter((c) => c.type == "direct").sort(byRecent),
    [conversation]
  );

  // One list for the selected chip; search filters whichever is selected
  const visible = useMemo(() => {
    const pool =
      chip === "direct"
        ? directConversation
        : chip === "groups"
        ? conversation.filter((c) => c.type == "group").sort(byRecent)
        : [...conversation].sort(byRecent);
    const q = searchText.trim().toLowerCase();
    if (!q) return pool;
    return pool.filter((item: any) => {
      const name = item.type === "direct" ? getOtherParticipant(item)?.name : item.name;
      return name?.toLowerCase().includes(q);
    });
  }, [chip, searchText, conversation, currentUserId]);

  const avatarRowItems = useMemo(() => {
    return directConversation.slice(0, 5).map((item: any) => {
      const other = getOtherParticipant(item);
      return {
        id: item._id, // conversation _id — this is what "Chatting" expects as `id`
        otherUserId: other?._id ?? other?.id ?? null,
        name: other?.name ?? "—",
        avatar: other?.avatar ?? null,
        defaultAvatarId: other?.defaultAvatarId ?? null,
        type: item.type,
        participants: item.participants, // pass through untouched, matches MyConversationList
      };
    });
  }, [directConversation, currentUserId]);

  const handleAvatarPress = (item: {
    id: string;
    otherUserId: string | null;
    name: string;
    avatar: string | null;
    type: string;
    participants: any;
  }) => {
    router.push({
      pathname: "/(main)/Chatting",
      params: {
        id: item.id,
        name: item.name,
        avatar: item.avatar ?? "",
        type: item.type,
        participants: JSON.stringify(item.participants ?? []),
      },
    });
  };

  /*
   * Long-press a chat: context menu -> themed confirmation -> backend.
   * Per-user and persistent: the server sets this user's history
   * boundary; the other participants keep their history and group
   * membership is untouched.
   */
  const handleConversationLongPress = async (item: ConversationProps) => {
    const isGroup = item.type === "group";
    const name = (isGroup ? item.name : getOtherParticipant(item)?.name) || "this chat";

    const menu = await showDialog({
      title: name,
      buttons: [
        {
          text: "Delete Chat",
          style: "destructive",
          icon: <Icon.TrashIcon size={17} color="#FFF5EB" weight="bold" />,
        },
        { text: "Cancel", style: "cancel" },
      ],
    });
    if (menu !== 0) return;

    const confirmed = await showDialog({
      title: "Delete Chat?",
      message: isGroup
        ? `This will permanently remove your existing conversation history in ${name} from your account. You will stay a member of the group.`
        : `This will permanently remove your existing conversation history with ${name} from your account. You can start a new conversation with this contact at any time.`,
      buttons: [
        { text: "Cancel", style: "cancel" },
        { text: "Delete Chat", style: "destructive" },
      ],
    });
    if (confirmed !== 1) return;

    const result = await deleteConversationRequest(item._id);
    if (!result.ok) {
      await showDialog({
        title: "Couldn't delete chat",
        message:
          result.status === 0
            ? "You're offline. Check your connection and try again."
            : result.message || "Something went wrong. Please try again.",
      });
      return;
    }

    setConversations((prev) => prev.filter((c) => c._id !== item._id));
    void dismissConversationNotifications(item._id);
    showToast("Chat deleted");
  };

  // 0 = New Chat, 1 = New Group (same screen, isGroup param)
  const openNew = (group: boolean) => {
    setMenuOpen(false);
    router.push({
      pathname: "/(main)/NewUserConversationModel",
      params: { isGroup: group ? "1" : "0" },
    });
  };

  // Camera: capture -> "Send To" (preview, caption, recipients). The photo
  // is uploaded there, once, only when the user actually sends it.
  // Cancelling the camera (or a denied permission) simply stays here.
  const handleCamera = async () => {
    if (sendingPhoto) return;
    setSendingPhoto(true);
    try {
      const uri = await takeChatPhoto();
      if (!uri) return;
      router.push({
        pathname: "/(main)/ForwardPicker",
        params: { localUri: uri, mediaType: "image" },
      });
    } finally {
      setSendingPhoto(false);
    }
  };

  const emptyText =
    chip === "groups" ? "No group created yet" : "You don't have any messages yet";

  return (
    <ScreenWrapper padBottom={false}>
      <View style={styles.container}>
        {/* ===== Header ===== */}
        <View style={styles.header}>
          <View style={styles.brand}>
            <Logo size={VerticalScale(34)} />
            <Text style={styles.brandText}>NexaChat</Text>
          </View>
          <View style={styles.headerButtons}>
            <Pressable
              onPress={handleCamera}
              accessibilityLabel="Take a photo"
              style={({ pressed }) => [styles.roundBtn, pressed && { opacity: 0.7 }]}
            >
              {sendingPhoto ? (
                <ActivityIndicator size="small" color={mocha.accentLight} />
              ) : (
                <Icon.Camera size={VerticalScale(20)} color={mocha.accentLight} />
              )}
            </Pressable>
            <Pressable
              onPress={() => setMenuOpen((o) => !o)}
              accessibilityLabel="Menu"
              style={({ pressed }) => [styles.roundBtn, pressed && { opacity: 0.7 }]}
            >
              <Icon.DotsThreeVertical size={VerticalScale(22)} weight="bold" color={mocha.accentLight} />
            </Pressable>
          </View>
        </View>

        <View style={styles.pad}>
          <SearchField value={searchText} onChangeText={setSearchText} />
        </View>

        {/* ===== Story row ===== */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, marginTop: VerticalScale(16) }}
          contentContainerStyle={{ gap: 14, paddingHorizontal: 20 }}
        >
          <Pressable style={styles.story} onPress={() => openNew(chip === "groups")}>
            <View>
              <View style={styles.ring}>
                <Avatar uri={user?.avatar ?? null} defaultAvatarId={user?.defaultAvatarId} size={56} />
              </View>
              <View style={styles.plusBadge}>
                <Icon.Plus size={11} weight="bold" color={mocha.onCaramel} />
              </View>
            </View>
            <Text style={styles.storyName}>Me</Text>
          </Pressable>

          {avatarRowItems.map((item) => (
            <Pressable key={item.id} style={styles.story} onPress={() => handleAvatarPress(item)}>
              <View style={styles.ring}>
                <Avatar
                  uri={item.avatar ?? null}
                  defaultAvatarId={item.defaultAvatarId}
                  size={56}
                  isGroup={false}
                />
              </View>
              <Text style={styles.storyName} numberOfLines={1}>
                {item.name?.split(" ")?.[0] ?? "—"}
              </Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* ===== Chips ===== */}
        <View style={styles.chips}>
          {CHIPS.map((c) => {
            const on = chip === c.key;
            return (
              <Pressable
                key={c.key}
                onPress={() => setChip(c.key)}
                style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && { opacity: 0.8 }]}
              >
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{c.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* ===== List ===== */}
        <FlatList
          data={visible}
          keyExtractor={(item, index) => item._id || String(index)}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: listPadding }}
          renderItem={({ item, index }) => (
            <MyConversationList
              item={item}
              router={router}
              onLongPress={handleConversationLongPress}
              showDivider={index < visible.length - 1}
              online={
                item.type === "direct" &&
                onlineIds.has(String(getOtherParticipant(item)?._id ?? ""))
              }
            />
          )}
          ListEmptyComponent={
            !loading ? <Text style={styles.empty}>{emptyText}</Text> : null
          }
        />

        {/* ===== Menu (anchored under the header, inside the insets) ===== */}
        {menuOpen && (
          <>
            <Pressable style={StyleSheet.absoluteFill as any} onPress={() => setMenuOpen(false)} />
            <GlassSurface blur intensity={50} caramel style={[styles.menu, { top: VerticalScale(64) }]}>
              <View style={styles.menuDark} />
              <MenuItem label="New Chat" icon={<Icon.ChatCircle size={18} color={mocha.accentLight} />} onPress={() => openNew(false)} />
              <MenuItem label="New Group" icon={<Icon.UsersThree size={18} color={mocha.accentLight} />} onPress={() => openNew(true)} />
              <MenuItem
                label="Settings"
                icon={<Icon.GearSix size={18} color={mocha.accentLight} />}
                onPress={() => {
                  setMenuOpen(false);
                  router.push("/(main)/AppSettings");
                }}
              />
            </GlassSurface>
          </>
        )}

        <FloatingTabBar
          active={chip === "groups" ? "groups" : "chats"}
          isRoot
          onPlus={() => openNew(chip === "groups")}
        />
      </View>
    </ScreenWrapper>
  );
};

const MenuItem = ({ label, icon, onPress }: { label: string; icon: React.ReactNode; onPress: () => void }) => (
  <Pressable onPress={onPress} style={({ pressed }) => [styles.menuItem, pressed && { opacity: 0.6 }]}>
    {icon}
    <Text style={styles.menuText}>{label}</Text>
  </Pressable>
);

export default Home;

const styles = StyleSheet.create({
  container: { flex: 1 },
  pad: { paddingHorizontal: 20 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: VerticalScale(10),
    paddingBottom: VerticalScale(12),
  },
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  brandText: { color: "#FFFFFF", fontFamily: fonts.extrabold, fontSize: VerticalScale(24) },
  headerButtons: { flexDirection: "row", gap: 10 },
  roundBtn: {
    width: VerticalScale(40),
    height: VerticalScale(40),
    borderRadius: VerticalScale(20),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: mocha.glassFill,
    borderWidth: 1,
    borderColor: mocha.glassBorderCaramel,
  },
  story: { alignItems: "center", width: VerticalScale(66) },
  ring: {
    padding: 2,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: mocha.accent,
  },
  plusBadge: {
    position: "absolute",
    right: 0,
    bottom: 0,
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: mocha.accent,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "#2A1812",
  },
  storyName: { color: "#FFFFFF", fontFamily: fonts.medium, fontSize: VerticalScale(12), marginTop: 6 },
  chips: { flexDirection: "row", gap: 10, paddingHorizontal: 20, marginTop: VerticalScale(14), marginBottom: 4 },
  chip: {
    paddingHorizontal: 20,
    height: VerticalScale(36),
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: mocha.glassFill,
    borderWidth: 1,
    borderColor: mocha.glassBorder,
  },
  chipOn: { backgroundColor: "rgba(213,142,80,0.30)", borderColor: mocha.glassBorderCaramel },
  chipText: { color: mocha.textMuted, fontFamily: fonts.semibold, fontSize: VerticalScale(13) },
  chipTextOn: { color: "#FFFFFF", fontFamily: fonts.bold },
  empty: {
    textAlign: "center",
    marginTop: VerticalScale(30),
    color: mocha.textMuted,
    fontFamily: fonts.semibold,
    fontSize: VerticalScale(15),
  },
  menu: { position: "absolute", right: 20, minWidth: 180, borderRadius: 16, paddingVertical: 6 },
  menuDark: { position: "absolute", top: 0, left: 0, right: 0, bottom: 0, backgroundColor: "rgba(22,11,8,0.88)" },
  menuItem: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 12 },
  menuText: { color: "#FFFFFF", fontFamily: fonts.semibold, fontSize: 14 },
});
