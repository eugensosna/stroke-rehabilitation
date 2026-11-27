package ua.edu.zsea.sosna.stroke.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;
import jakarta.persistence.Version;
import jakarta.validation.constraints.NotNull;

import java.time.OffsetDateTime;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import org.springframework.data.annotation.CreatedDate;
import org.springframework.data.annotation.LastModifiedDate;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;
import ua.edu.zsea.sosna.stroke.model.AuthProvider;
import ua.edu.zsea.sosna.stroke.model.Roles;


@Entity
@Table(name = "Users")
@EntityListeners(AuditingEntityListener.class)
@Getter
@Setter
//@RequiredArgsConstructor(staticName = "of")
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @Column(nullable = false, updatable = false)
    @SequenceGenerator(
            name = "primary_sequence",
            sequenceName = "primary_sequence",
            allocationSize = 1,
            initialValue = 10000
    )
    @GeneratedValue(
            strategy = GenerationType.SEQUENCE,
            generator = "primary_sequence"
    )
    private Long id;

    @Column(columnDefinition = "text")
    private String name;

    @NotNull
    @Column
    private String email;

    @NotNull
    @Column(columnDefinition = "text")
    private String password;

    @NotNull
    @Column(columnDefinition = "text")
    private String fullName;

    /** Коротка інформація про себе */
    @Column(length = 300)
    private String bio;

    /** Аватар: "preset:{id}" або data URL зменшеного зображення */
    @Column(columnDefinition = "text")
    private String avatar;

    @Column
    private String resetUuid;

    @Column
    private OffsetDateTime resetStart;

    @Column
    @Enumerated(EnumType.STRING)
    private Roles role;

    @NotNull
    @Column(nullable = false, length = 16)
    @Enumerated(EnumType.STRING)
    @Builder.Default
    private AuthProvider authProvider = AuthProvider.LOCAL;

    /** Коли і з якою версією Політики конфіденційності погодився користувач */
    @Column
    private OffsetDateTime privacyAcceptedAt;

    @Column(length = 16)
    private String privacyPolicyVersion;

    /** Останній вхід — основа для строку зберігання неактивних профілів */
    @Column
    private OffsetDateTime lastLoginAt;

    /** Запит на видалення акаунта; після пільгового строку акаунт видаляється */
    @Column
    private OffsetDateTime deletionRequestedAt;

    /** Профіль знеособлено: персональні дані видалено, лишилась числова статистика */
    @Column
    private OffsetDateTime anonymizedAt;

    @CreatedDate
    @Column(nullable = false, updatable = false)
    private OffsetDateTime dateCreated;

    @LastModifiedDate
    @Column(nullable = false)
    private OffsetDateTime lastUpdated;
    
    @Version
    @Column()
    private int version;

}
