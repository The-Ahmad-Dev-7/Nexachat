import React, { useEffect, useMemo, useState } from "react";
import {
  FlatList,
  Keyboard,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { themedAlert } from "@/components/ThemedDialog";
import { fonts, mocha } from "@/constants/theme";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as Icon from "phosphor-react-native";
import * as ImagePicker from "expo-image-picker";
import Avatar from "@/components/Avatar";
import BackButton from "@/components/BackButton";
import ScreenWrapper from "@/components/ScreenWrapper";
import SearchField from "@/components/SearchField";
import CaramelButton from "@/components/CaramelButton";
import FloatingTabBar from "@/components/FloatingTabBar";
import { useBottomClearance } from "@/hooks/useBottomClearance";
import { VerticalScale } from "@/utils/styling";
import { useAuth } from "@/context/authcontext";
import { getcontacts, newConversation } from "@/socket/socketEvents";
import { ReadyToUploadFile } from "@/services/imageService";
import { requestPresence, usePresence } from "@/socket/presence";
import { ResponseProps } from "@/types";

/** One screen, two modes: isGroup=0 -> New Chat, isGroup=1 -> New Group. */
const NewUserConversationModel = () => {
  const { isGroup } = useLocalSearchParams();
  const isGroupModeInChat = isGroup === "1";
  const [groupAvatar, setGroupAvatar] = useState<{ uri: string } | null>(null);
  const router = useRouter();
  const [groupName, setGroupName] = useState("");
  const [selectedParticipant, setSelectedParticipant] = useState<string[]>([]);
  const { user: currentUser } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [contacts, setContacts] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const onlineIds = usePresence();
  const clearance = useBottomClearance();

  // The tab bar is hidden while typing so it never rides up on the keyboard.
  useEffect(() => {
    const show = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow",
      () => setKeyboardOpen(true)
    );
    const hide = Keyboard.addListener(
      Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide",
      () => setKeyboardOpen(false)
    );
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    getcontacts(processGetContact);
    newConversation(processNewConversation);
    getcontacts({});
    return () => {
      getcontacts(processGetContact, true);
      newConversation(processNewConversation, true);
    };
  }, []);

  const processGetContact = (res: ResponseProps) => {
    if (res.success) {
      setContacts(res.data);
      // online dots for every contact, not only people you already chat with
      requestPresence((res.data as any[]).map((c) => c.id));
    }
  };

  const processNewConversation = (res: any) => {
    setIsLoading(false);
    if (res.success) {
      router.back();
      router.push({
        pathname: "/(main)/Chatting",
        params: {
          id: res.data._id,
          name: res.data.name,
          email: res.data.email,
          avatar: res.data.avatar,
          type: res.data.type,
          participants: JSON.stringify(res.data.participants),
        },
      });
    } else {
      themedAlert("Error", res.msg);
    }
  };

  const PickImage = async () => {
    const permissionResult =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      themedAlert("Permission Required", "Permission to access gallery is required!");
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      aspect: [1, 1],
      quality: 1,
    });

    if (!result.canceled) {
      setGroupAvatar(result.assets[0]);
    }
  };

  const toggleSelectedUser = (user: any) => {
    setSelectedParticipant((prev: any) => {
      if (prev.includes(user.id)) {
        return prev.filter((id: string) => id !== user.id);
      } else {
        return [...prev, user.id];
      }
    });
  };

  // Rules kept: a name and at least 2 members.
  const canCreate = groupName.trim().length > 0 && selectedParticipant.length >= 2;

  const createNewGroup = async () => {
    if (!isGroupModeInChat || !currentUser || !canCreate) {
      return;
    }
    setIsLoading(true);
    try {
      let avatar = null;
      if (groupAvatar) {
        const UploadResults = await ReadyToUploadFile(
          groupAvatar,
          "group-avatars"
        );
        if (UploadResults.success) {
          avatar = UploadResults.data;
        }
      }
      newConversation({
        type: "group",
        participants: [currentUser.id, ...selectedParticipant],
        name: groupName.trim(),
        avatar,
      });
    } catch (error: any) {
      themedAlert("Error", error?.msg || "Something went wrong.");
    } finally {
      setIsLoading(false);
    }
  };

  const onSelectUser = (user: any) => {
    if (!currentUser) {
      themedAlert("Authentication", "Please Login to start the Conversation ");
      return;
    }

    if (isGroupModeInChat) {
      toggleSelectedUser(user);
    } else {
      newConversation({
        type: "direct",
        participants: [currentUser.id, user.id],
      });
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name?.toLowerCase().includes(q) || c.email?.toLowerCase().includes(q)
    );
  }, [contacts, search]);

  const renderContact = ({ item: user }: { item: any }) => {
    const isSelected = selectedParticipant.includes(user.id);
    return (
      <Pressable
        onPress={() => onSelectUser(user)}
        style={({ pressed }) => [styles.contactRow, pressed && { opacity: 0.7 }]}
      >
        <View>
          <Avatar size={46} uri={user.avatar ?? null} defaultAvatarId={user.defaultAvatarId} />
          {!isGroupModeInChat && onlineIds.has(user.id) && <View style={styles.onlineDot} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={styles.contactName} numberOfLines={1}>
            {user.name}
          </Text>
          <Text style={styles.contactEmail} numberOfLines={1}>
            {user.email}
          </Text>
        </View>
        {isGroupModeInChat && (
          <View style={[styles.check, isSelected && styles.checkOn]}>
            {isSelected && <Icon.Check size={14} weight="bold" color={mocha.onCaramel} />}
          </View>
        )}
      </Pressable>
    );
  };

  return (
    <ScreenWrapper padBottom={false}>
      <View style={[styles.container, isGroupModeInChat && !keyboardOpen && { paddingBottom: clearance }]}>
        {/* HEADER */}
        <View style={styles.header}>
          <View style={styles.backCircle}>
            <BackButton onPress={() => router.back()} color="#FFFFFF" iconsize={20} />
          </View>
          <View>
            <Text style={styles.title}>{isGroupModeInChat ? "New Group" : "New Chat"}</Text>
            <Text style={styles.subtitle}>
              {isGroupModeInChat
                ? `${selectedParticipant.length} selected`
                : `${contacts.length} contact${contacts.length === 1 ? "" : "s"}`}
            </Text>
          </View>
        </View>

        {isGroupModeInChat ? (
          <View style={styles.groupInfo}>
            {/* three layered glass rings around the group photo */}
            <Pressable onPress={PickImage} style={styles.ringsHost}>
              <View style={[styles.ringLayer, { width: 190, height: 190 }]} />
              <View style={[styles.ringLayer, { width: 160, height: 160, borderColor: "rgba(213,142,80,0.45)" }]} />
              <View style={[styles.ringLayer, { width: 132, height: 132, borderColor: mocha.accent }]} />
              <Avatar uri={groupAvatar?.uri || null} isGroup size={108} />
              <View style={styles.pencil}>
                <Icon.PencilSimple size={16} weight="bold" color={mocha.onCaramel} />
              </View>
            </Pressable>

            <View style={styles.nameField}>
              <Icon.Users size={18} color={mocha.textMuted} />
              <TextInput
                value={groupName}
                onChangeText={setGroupName}
                placeholder="Group name"
                placeholderTextColor={mocha.textFaint}
                selectionColor={mocha.accent}
                style={styles.nameInput}
              />
            </View>
            <Text style={styles.sectionLabel}>Add members</Text>
          </View>
        ) : (
          <View>
            <View style={styles.pad}>
              <SearchField value={search} onChangeText={setSearch} />
            </View>
            <Pressable
              onPress={() => router.setParams({ isGroup: "1" })}
              style={({ pressed }) => [styles.newGroupRow, pressed && { opacity: 0.7 }]}
            >
              <View style={styles.groupTile}>
                <Icon.UsersThree size={24} color={mocha.accentLight} />
              </View>
              <View>
                <Text style={styles.contactName}>New Group</Text>
                <Text style={styles.contactEmail}>Chat with several people</Text>
              </View>
            </Pressable>
            <Text style={[styles.sectionLabel, styles.pad]}>Contacts</Text>
          </View>
        )}

        {/* CONTACTS */}
        <FlatList
          data={filtered}
          keyExtractor={(u, i) => u.id || String(i)}
          renderItem={renderContact}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingBottom: isGroupModeInChat ? 12 : keyboardOpen ? 16 : clearance,
          }}
        />

        {isGroupModeInChat && (
          <View style={styles.createWrap}>
            <CaramelButton
              title="Create Group"
              onPress={createNewGroup}
              disabled={!canCreate}
              loading={isLoading}
            />
          </View>
        )}

        {!keyboardOpen && <FloatingTabBar active={isGroupModeInChat ? "groups" : "chats"} />}
      </View>
    </ScreenWrapper>
  );
};

export default NewUserConversationModel;

const styles = StyleSheet.create({
  container: { flex: 1 },
  pad: { paddingHorizontal: 20 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 20,
    paddingTop: VerticalScale(10),
    paddingBottom: VerticalScale(14),
  },
  backCircle: {
    width: VerticalScale(42),
    height: VerticalScale(42),
    borderRadius: VerticalScale(21),
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: mocha.glassFill,
    borderWidth: 1,
    borderColor: mocha.glassBorder,
  },
  title: { color: "#FFFFFF", fontFamily: fonts.extrabold, fontSize: VerticalScale(22) },
  subtitle: { color: mocha.textMuted, fontFamily: fonts.medium, fontSize: VerticalScale(12) },
  newGroupRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 20,
    paddingVertical: VerticalScale(16),
  },
  groupTile: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(213,142,80,0.28)",
    borderWidth: 1,
    borderColor: mocha.glassBorderCaramel,
  },
  sectionLabel: {
    color: mocha.accent,
    fontFamily: fonts.bold,
    fontSize: VerticalScale(12),
    marginBottom: 6,
  },
  contactRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: VerticalScale(11) },
  contactName: { color: "#FFFFFF", fontFamily: fonts.bold, fontSize: VerticalScale(15) },
  contactEmail: { color: mocha.textMuted, fontFamily: fonts.regular, fontSize: VerticalScale(12), marginTop: 1 },
  separator: { height: StyleSheet.hairlineWidth, backgroundColor: "rgba(255,255,255,0.14)" },
  onlineDot: {
    position: "absolute",
    top: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: mocha.online,
    borderWidth: 2,
    borderColor: "#2A1812",
  },
  check: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.35)",
  },
  checkOn: { backgroundColor: mocha.accent, borderColor: mocha.accent },
  groupInfo: { paddingHorizontal: 20, alignItems: "stretch" },
  ringsHost: { alignSelf: "center", alignItems: "center", justifyContent: "center", width: 190, height: 190 },
  ringLayer: {
    position: "absolute",
    borderRadius: 999,
    borderWidth: 1,
    borderColor: mocha.glassBorder,
    backgroundColor: "rgba(255,255,255,0.05)",
  },
  pencil: {
    position: "absolute",
    right: 30,
    bottom: 26,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: mocha.accent,
    borderWidth: 2,
    borderColor: "#2A1812",
  },
  nameField: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    height: VerticalScale(48),
    marginTop: VerticalScale(10),
    marginBottom: VerticalScale(16),
    paddingHorizontal: 18,
    borderRadius: 999,
    backgroundColor: mocha.glassFill,
    borderWidth: 1,
    borderColor: mocha.glassBorder,
  },
  nameInput: { flex: 1, color: "#FFFFFF", fontFamily: fonts.medium, fontSize: 14, paddingVertical: 0 },
  createWrap: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 4 },
});
